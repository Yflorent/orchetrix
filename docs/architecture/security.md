# Orchestrix - Architecture Sécurité

**Version:** 1.0
**Date:** 2026-04-11
**Auteur:** Software Architect

---

## 1. Vue d'Ensemble

La sécurité d'Orchestrix couvre l'authentification multi-méthode, l'autorisation RBAC granulaire, le chiffrement des données sensibles, l'audit trail et la conformité. Le système est multi-tenant avec isolation stricte par organisation.

---

## 2. Authentification

### 2.1 JWT (JSON Web Tokens)

```
┌──────────┐    ┌──────────┐    ┌──────────┐
│  Login   │───▶│  Auth    │───▶│  JWT     │
│  /SSO    │    │  Service │    │  (jose)  │
└──────────┘    └──────────┘    └──────┬───┘
                                       │
                     ┌─────────────────┼─────────────────┐
                     ▼                 ▼                 ▼
              ┌──────────┐    ┌──────────────┐   ┌──────────┐
              │ Access   │    │ Refresh      │   │ Session  │
              │ Token    │    │ Token        │   │ (Redis)  │
              │ (15 min) │    │ (7 days)     │   │          │
              └──────────┘    └──────────────┘   └──────────┘
```

**Access Token** (courte durée):
```json
{
  "sub": "user-uuid",
  "org": "org-uuid",
  "role": "admin",
  "permissions": ["missions.write", "agents.read"],
  "iat": 1712800000,
  "exp": 1712800900
}
```

**Refresh Token** (longue durée):
- Stocké en HTTP-only secure cookie
- Rotation à chaque utilisation (invalidation du précédent)
- Lié à une session en DB pour révocation

### 2.2 SSO (Single Sign-On)

| Provider | Protocole | Configuration |
|----------|-----------|---------------|
| Google Workspace | OIDC | Client ID + Secret |
| Microsoft Entra ID | OIDC | Tenant + Client ID |
| Okta | SAML 2.0 / OIDC | Issuer URL + Client |

Flow SSO:
1. Redirect vers provider → `GET /api/v1/auth/sso/:provider`
2. Provider authentifie et redirect → `GET /api/v1/auth/sso/:provider/callback`
3. Validation du token/assertion
4. Upsert utilisateur (création si première connexion)
5. Émission JWT Orchestrix

### 2.3 Authentification Agent (Pulse)

Les agents s'authentifient avec des JWT éphémères émis par le Pulse Engine:

```typescript
// JWT agent (durée: timeout du pulse + grace period)
{
  "sub": "agent-uuid",
  "org": "org-uuid",
  "run": "run-uuid",
  "type": "pulse",
  "scope": ["missions.checkout", "missions.update", "comments.create"],
  "exp": calculatedFromTimeout
}
```

Scopes limités:
- Un agent ne peut modifier que les missions qui lui sont assignées
- Un agent ne peut pas créer d'autres agents
- Un agent ne peut pas modifier la configuration de l'organisation

---

## 3. Autorisation (RBAC)

### 3.1 Modèle de Permissions

```
Organisation
  └── Rôle (conseil, admin, member, viewer, custom)
       └── Permissions[]
            └── resource.action (ex: missions.write)
```

### 3.2 Permissions Prédéfinies

| Ressource | Actions | Description |
|-----------|---------|-------------|
| `organisations` | `read`, `write`, `delete`, `settings` | Gestion org |
| `agents` | `read`, `write`, `delete`, `configure`, `budget` | Gestion agents |
| `missions` | `read`, `write`, `delete`, `assign`, `checkout` | Gestion missions |
| `pulses` | `read`, `trigger`, `cancel` | Gestion pulses |
| `analytics` | `read`, `export` | Accès analytics |
| `knowledge` | `read`, `write`, `delete` | Knowledge base |
| `capacites` | `read`, `write`, `install` | Gestion capacités |
| `notifications` | `read`, `manage` | Préférences notif |
| `roles` | `read`, `write` | Gestion rôles custom |
| `approvals` | `read`, `review` | Gestion approbations |
| `marketplace` | `browse`, `install`, `publish` | Marketplace |
| `audit` | `read` | Consultation audit |

### 3.3 Rôles Prédéfinis

| Rôle | Permissions | Description |
|------|-------------|-------------|
| **conseil** | Toutes | Administrateur complet |
| **admin** | Toutes sauf `organisations.delete`, `roles.write` | Gestionnaire |
| **member** | `*.read`, `missions.write`, `missions.assign`, `comments.write`, `knowledge.write` | Membre actif |
| **viewer** | `*.read` | Lecture seule |

### 3.4 Middleware RBAC

```typescript
// middleware/rbac.ts
export function requirePermission(...permissions: string[]) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const { userId, organisationId } = req.auth;

    // Cache Redis (5 min TTL)
    const userPermissions = await getPermissions(userId, organisationId);

    const hasAll = permissions.every(p => userPermissions.includes(p));
    if (!hasAll) {
      throw new ForbiddenError('Insufficient permissions', { required: permissions });
    }

    next();
  };
}

// Usage dans les routes
router.post('/missions',
  requirePermission('missions.write'),
  validate(createMissionSchema),
  missionController.create
);
```

### 3.5 Héritage Hiérarchique

Les rôles custom peuvent hériter d'un rôle parent:

```typescript
// Résolution des permissions (avec héritage)
async function resolvePermissions(roleId: string): Promise<string[]> {
  const role = await db.query.customRoles.findFirst({ where: eq(customRoles.id, roleId) });
  const ownPermissions = role.permissions as string[];

  if (role.inheritsFrom) {
    const parentPermissions = await resolvePermissions(role.inheritsFrom);
    return [...new Set([...parentPermissions, ...ownPermissions])];
  }

  return ownPermissions;
}
```

---

## 4. Multi-Tenant Isolation

### 4.1 Stratégie

Isolation au niveau de la base de données (shared schema, org filter):

```typescript
// middleware/tenant.ts
export function tenantContext() {
  return (req: Request, res: Response, next: NextFunction) => {
    const organisationId = req.auth.org;
    req.organisationId = organisationId;

    // Tous les services utilisent ce filtre automatiquement
    req.db = createScopedClient(organisationId);
    next();
  };
}

// Scoped DB client ajoute automatiquement WHERE organisation_id = :orgId
```

### 4.2 Règles d'Isolation

- Chaque requête DB inclut un filtre `organisation_id`
- Les jointures cross-organisation sont interdites
- Les index incluent `organisation_id` en premier pour le partitionnement logique
- Les jobs async (BullMQ) incluent `organisationId` dans le payload

### 4.3 Row-Level Security (RLS) - Couche Supplémentaire

```sql
-- Politique RLS sur les missions (défense en profondeur)
ALTER TABLE missions ENABLE ROW LEVEL SECURITY;

CREATE POLICY missions_org_isolation ON missions
  USING (organisation_id = current_setting('app.current_org_id')::uuid);
```

---

## 5. Chiffrement

### 5.1 Données au Repos

| Donnée | Méthode | Clé |
|--------|---------|-----|
| Mots de passe | bcrypt (cost 12) | N/A (hash) |
| Secrets agents (adapter config) | AES-256-GCM | Master key (env var) |
| Tokens SSO | AES-256-GCM | Master key |
| Pièces jointes | AES-256-GCM | Per-org key |

```typescript
// utils/crypto.ts
import { createCipheriv, createDecipheriv, randomBytes } from 'crypto';

export function encrypt(plaintext: string, key: Buffer): EncryptedData {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return { encrypted: encrypted.toString('base64'), iv: iv.toString('base64'), tag: tag.toString('base64') };
}
```

### 5.2 Données en Transit

- HTTPS obligatoire (TLS 1.3)
- WebSocket sur WSS uniquement
- Headers de sécurité (HSTS, CSP, X-Frame-Options)

### 5.3 Rotation des Clés

- Master key: rotation manuelle avec période de transition (anciennes clés gardées pour déchiffrement)
- JWT signing key: rotation automatique mensuelle via JWKS

---

## 6. Rate Limiting

### 6.1 Stratégie Multi-Couche

| Couche | Limite | Fenêtre | Cible |
|--------|--------|---------|-------|
| Global | 5000 req | 1 min | Par IP |
| Auth | 10 tentatives | 15 min | Par IP + email |
| API (standard) | 1000 req | 1 min | Par org |
| API (analytics) | 100 req | 1 min | Par org |
| WebSocket events | 500 events | 1 min | Par org |
| File upload | 50 | 1 heure | Par org |

### 6.2 Implémentation (Redis Sliding Window)

```typescript
// middleware/rate-limit.ts
import { RateLimiterRedis } from 'rate-limiter-flexible';

export const apiRateLimiter = new RateLimiterRedis({
  storeClient: redisClient,
  keyPrefix: 'rl:api',
  points: 1000,         // Requêtes
  duration: 60,          // Par minute
  blockDuration: 60,     // Block 1 min si dépassé
});
```

---

## 7. Headers de Sécurité

```typescript
// middleware: helmet + custom
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],  // Tailwind
      imgSrc: ["'self'", "data:", "https:"],
      connectSrc: ["'self'", "wss:"],
      fontSrc: ["'self'"],
      objectSrc: ["'none'"],
      frameAncestors: ["'none'"],
    },
  },
  hsts: { maxAge: 31536000, includeSubDomains: true, preload: true },
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
}));

// CORS
app.use(cors({
  origin: ALLOWED_ORIGINS,
  credentials: true,
  methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));
```

---

## 8. Audit Trail

### 8.1 Événements Audités

Toutes les actions mutantes sont enregistrées dans `audit_logs`:

- Création, modification, suppression de ressources
- Connexions, déconnexions, échecs d'authentification
- Changements de permissions et rôles
- Pulse triggers et résultats
- Checkout/release de missions
- Export de données

### 8.2 Immutabilité

- Les audit logs sont append-only (pas de UPDATE/DELETE)
- Rétention configurable par organisation (90j standard, 365j+ enterprise)
- Recherche par acteur, ressource, type d'action, plage temporelle

---

## 9. Sécurité des Agents

### 9.1 Principe du Moindre Privilège

- JWT éphémère par pulse run (durée = timeout + grace)
- Scopes limités aux actions nécessaires
- Pas d'accès à la configuration organisation
- Pas de création/suppression d'agents
- Accès lecture limité à l'organisation assignée

### 9.2 Budget comme Garde-fou

- Budget mensuel par agent en centimes
- Pause automatique à 100%
- Warning à 80% (notification conseil)
- Les agents ne peuvent pas modifier leur propre budget

### 9.3 Sandbox Mode

Mode sandbox pour les agents non vérifiés:
- Exécution dans un environnement isolé
- Pas d'accès réseau externe (sauf API Orchestrix)
- Pas d'accès filesystem (sauf workspace dédié)
- Timeout strict (5 min par défaut)
- Logs complets pour review

---

## 10. Conformité

### 10.1 GDPR Ready

- Export données utilisateur (`GET /api/v1/users/me/export`)
- Suppression compte (`DELETE /api/v1/users/me` - soft delete 30j puis purge)
- Consentement explicite à l'inscription
- Politique de rétention des données documentée
- DPA (Data Processing Agreement) template disponible

### 10.2 SOC 2 Ready

- Audit trail complet et immutable
- Contrôles d'accès documentés (RBAC)
- Chiffrement au repos et en transit
- Monitoring et alertes de sécurité
- Incident response plan documenté
