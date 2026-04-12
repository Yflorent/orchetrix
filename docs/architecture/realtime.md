# Orchestrix - Architecture Temps Réel

**Version:** 1.0
**Date:** 2026-04-11
**Auteur:** Software Architect

---

## 1. Vue d'Ensemble

L'architecture temps réel d'Orchestrix repose sur Socket.io avec Redis adapter pour la scalabilité multi-instance. Elle alimente le dashboard live, les notifications in-app, la collaboration sur les missions et les mises à jour de statut en temps réel.

---

## 2. Architecture

```
┌─────────────────┐     ┌─────────────────┐     ┌─────────────────┐
│   Client Web    │     │   Client Web    │     │   Client PWA    │
│  (Socket.io)    │     │  (Socket.io)    │     │  (Socket.io)    │
└────────┬────────┘     └────────┬────────┘     └────────┬────────┘
         │                       │                       │
         ▼                       ▼                       ▼
┌──────────────────────────────────────────────────────────────────┐
│                    Load Balancer (sticky sessions)                │
└─────────────────────────┬────────────────────────────────────────┘
              ┌───────────┼───────────┐
              ▼           ▼           ▼
        ┌──────────┐ ┌──────────┐ ┌──────────┐
        │ API #1   │ │ API #2   │ │ API #3   │
        │ Socket.io│ │ Socket.io│ │ Socket.io│
        └────┬─────┘ └────┬─────┘ └────┬─────┘
             │             │             │
             ▼             ▼             ▼
        ┌────────────────────────────────────┐
        │        Redis Pub/Sub Adapter       │
        │    (synchronisation cross-instance) │
        └────────────────────────────────────┘
```

---

## 3. Namespaces et Rooms

### 3.1 Namespace: `/dashboard`

Dashboard temps réel de l'organisation.

| Room | Format | Événements |
|------|--------|-----------|
| `org:{orgId}` | Tous les membres de l'org | `pulse.started`, `pulse.completed`, `mission.updated`, `cost.tick` |
| `org:{orgId}:agents` | Vue agents | `agent.status_changed`, `agent.budget_updated` |

### 3.2 Namespace: `/missions`

Mises à jour des missions en temps réel.

| Room | Format | Événements |
|------|--------|-----------|
| `org:{orgId}:board` | Vue Kanban/Liste | `mission.created`, `mission.status_changed`, `mission.assigned` |
| `mission:{missionId}` | Détail mission | `comment.created`, `document.updated`, `attachment.added`, `status.changed` |

### 3.3 Namespace: `/notifications`

Notifications personnelles.

| Room | Format | Événements |
|------|--------|-----------|
| `user:{userId}` | Notifications utilisateur | `notification.new`, `notification.read` |

---

## 4. Protocole de Communication

### 4.1 Authentification WebSocket

```typescript
// Client
const socket = io('/dashboard', {
  auth: { token: jwtToken },
  transports: ['websocket', 'polling'],  // WebSocket first, fallback polling
});

// Server
io.of('/dashboard').use(async (socket, next) => {
  const token = socket.handshake.auth.token;
  try {
    const payload = await verifyJwt(token);
    socket.data.userId = payload.userId;
    socket.data.organisationId = payload.organisationId;
    next();
  } catch {
    next(new Error('Authentication failed'));
  }
});
```

### 4.2 Auto-Join Rooms

```typescript
io.of('/dashboard').on('connection', (socket) => {
  const { organisationId } = socket.data;
  
  // Auto-join org room
  socket.join(`org:${organisationId}`);
  
  // Client peut rejoindre des rooms spécifiques
  socket.on('join:mission', (missionId: string) => {
    // Vérifier permissions avant join
    socket.join(`mission:${missionId}`);
  });
  
  socket.on('leave:mission', (missionId: string) => {
    socket.leave(`mission:${missionId}`);
  });
});
```

### 4.3 Format des Événements

```typescript
interface RealtimeEvent {
  type: string;           // ex: 'mission.status_changed'
  payload: unknown;       // Données spécifiques à l'événement
  timestamp: string;      // ISO 8601
  actorId?: string;       // Agent ou user qui a causé l'événement
  actorType?: 'agent' | 'user';
}

// Exemple: mission status changed
{
  type: 'mission.status_changed',
  payload: {
    missionId: 'uuid',
    identifier: 'ORC-42',
    title: 'Setup CI/CD',
    from: 'todo',
    to: 'in_progress',
    agentId: 'uuid',
    agentName: 'Developer Agent',
  },
  timestamp: '2026-04-11T10:00:00.000Z',
  actorId: 'uuid',
  actorType: 'agent',
}
```

---

## 5. Event Pipeline

```
┌──────────────┐     ┌──────────────┐     ┌──────────────┐
│   Service    │────▶│  Event Bus   │────▶│  Dispatcher  │
│ (ex: Mission)│     │ (Redis P/S)  │     │              │
└──────────────┘     └──────────────┘     └──────┬───────┘
                                                  │
                     ┌────────────────────────────┼────────────────┐
                     ▼                            ▼                ▼
              ┌──────────────┐          ┌──────────────┐  ┌──────────────┐
              │  Socket.io   │          │ Notification │  │  Analytics   │
              │   Emitter    │          │   Worker     │  │   Worker     │
              └──────────────┘          └──────────────┘  └──────────────┘
```

Le dispatcher écoute le bus d'événements et route chaque événement vers les handlers appropriés:
1. **Socket.io Emitter**: push temps réel vers les clients connectés
2. **Notification Worker**: génère notifications (in-app, email, Slack, etc.)
3. **Analytics Worker**: enregistre métriques dans TimescaleDB

---

## 6. Gestion de la Connexion Client

### 6.1 Reconnexion Automatique

```typescript
const socket = io('/dashboard', {
  reconnection: true,
  reconnectionAttempts: 10,
  reconnectionDelay: 1000,
  reconnectionDelayMax: 30000,
  timeout: 20000,
});

// Côté client: resync après reconnexion
socket.on('connect', () => {
  if (socket.recovered) {
    // Socket.io v4 connection state recovery
    // Les événements manqués pendant la déconnexion sont rejoués
    return;
  }
  // Reconnexion complète: refetch les données critiques
  queryClient.invalidateQueries();
});
```

### 6.2 Connection State Recovery (Socket.io v4)

Socket.io v4 supporte nativement la récupération d'état de connexion:

```typescript
// Server
const io = new Server(httpServer, {
  connectionStateRecovery: {
    maxDisconnectionDuration: 2 * 60 * 1000,  // 2 minutes
    skipMiddlewares: true,
  },
});
```

Pendant les déconnexions < 2 minutes, les événements sont mis en buffer dans Redis et rejoués à la reconnexion.

### 6.3 Heartbeat / Keep-alive

```typescript
// Socket.io gère le ping/pong automatiquement
const io = new Server(httpServer, {
  pingTimeout: 60000,
  pingInterval: 25000,
});
```

---

## 7. Scalabilité

### 7.1 Redis Adapter

```typescript
import { createAdapter } from '@socket.io/redis-adapter';
import { createClient } from 'redis';

const pubClient = createClient({ url: REDIS_URL });
const subClient = pubClient.duplicate();

io.adapter(createAdapter(pubClient, subClient));
```

Cela permet à plusieurs instances API de partager les événements WebSocket via Redis Pub/Sub.

### 7.2 Sticky Sessions

Le load balancer doit router les requêtes WebSocket vers la même instance:

```nginx
# nginx.conf
upstream api {
  ip_hash;  # Sticky sessions basées sur l'IP client
  server api-1:3000;
  server api-2:3000;
  server api-3:3000;
}
```

### 7.3 Limites

| Métrique | Limite | Action |
|----------|--------|--------|
| Connexions par org | 100 | Soft limit, log warning |
| Connexions par instance | 10 000 | Scale horizontal |
| Événements/sec par org | 500 | Throttle + batch |
| Taille message | 1 MB | Reject |

---

## 8. Monitoring WebSocket

| Métrique | Type | Description |
|----------|------|-------------|
| `ws_connections_active` | Gauge | Connexions actives par namespace |
| `ws_events_emitted_total` | Counter | Événements émis par type |
| `ws_connection_duration_ms` | Histogram | Durée des connexions |
| `ws_reconnections_total` | Counter | Reconnexions par cause |
| `ws_message_size_bytes` | Histogram | Taille des messages |

---

## 9. Mode Offline (PWA)

Quand la connexion WebSocket est perdue:

1. L'app passe en mode "offline indicator" (bandeau UI)
2. Les actions utilisateur sont mises en queue localement (IndexedDB)
3. À la reconnexion:
   - Socket.io Connection State Recovery rejoue les événements manqués (< 2 min)
   - Au-delà: TanStack Query re-fetch les données serveur
   - Les actions en queue sont rejouées séquentiellement avec résolution de conflits
4. Conflits: stratégie "last write wins" avec notification utilisateur si conflit détecté
