# Orchestrix - Architecture Analytics

**Version:** 1.0
**Date:** 2026-04-11
**Auteur:** Software Architect

---

## 1. Vue d'Ensemble

Le système analytics d'Orchestrix collecte, agrège et visualise les métriques d'activité des agents, des missions et des coûts. Il repose sur TimescaleDB pour le stockage time-series et des agrégations continues pour les performances.

---

## 2. Architecture

```
┌─────────────┐   ┌─────────────┐   ┌─────────────┐
│ Pulse Engine│   │ Mission Svc │   │  Agent Svc  │
└──────┬──────┘   └──────┬──────┘   └──────┬──────┘
       │                 │                 │
       ▼                 ▼                 ▼
┌──────────────────────────────────────────────────┐
│              Event Bus (Redis Pub/Sub)            │
└─────────────────────────┬────────────────────────┘
                          │
                          ▼
┌──────────────────────────────────────────────────┐
│              Analytics Worker (BullMQ)            │
│                                                  │
│  ┌────────────┐ ┌─────────────┐ ┌─────────────┐ │
│  │ Collector  │ │ Aggregator  │ │  Exporter   │ │
│  │ (raw→TS)  │ │ (hourly/day)│ │ (PDF/CSV)   │ │
│  └────────────┘ └─────────────┘ └─────────────┘ │
└─────────────────────────┬────────────────────────┘
                          │
                          ▼
┌──────────────────────────────────────────────────┐
│              TimescaleDB (extension PG)           │
│                                                  │
│  ┌────────────┐ ┌─────────────┐ ┌─────────────┐ │
│  │  metrics   │ │metrics_hourly│ │metrics_daily│ │
│  │  (raw)     │ │  (cont. agg)│ │ (cont. agg) │ │
│  └────────────┘ └─────────────┘ └─────────────┘ │
└──────────────────────────────────────────────────┘
```

---

## 3. Métriques Collectées

### 3.1 Métriques Pulse

| Métrique | Type | Description | Fréquence |
|----------|------|-------------|-----------|
| `pulse.duration_ms` | Histogram | Durée d'exécution du pulse | Par run |
| `pulse.tokens_input` | Counter | Tokens en entrée | Par run |
| `pulse.tokens_output` | Counter | Tokens en sortie | Par run |
| `pulse.cost_cents` | Counter | Coût en centimes | Par run |
| `pulse.turns` | Counter | Nombre de tours | Par run |
| `pulse.status` | Label | Résultat (completed/failed/timeout) | Par run |

### 3.2 Métriques Mission

| Métrique | Type | Description | Fréquence |
|----------|------|-------------|-----------|
| `mission.created` | Counter | Missions créées | Par événement |
| `mission.completed` | Counter | Missions terminées | Par événement |
| `mission.time_to_complete_ms` | Histogram | Temps de résolution | Par mission terminée |
| `mission.time_in_status_ms` | Histogram | Temps dans chaque statut | Par transition |
| `mission.blocked_count` | Counter | Nombre de blocages | Par événement |
| `mission.comment_count` | Counter | Commentaires ajoutés | Par événement |

### 3.3 Métriques Agent

| Métrique | Type | Description | Fréquence |
|----------|------|-------------|-----------|
| `agent.missions_completed` | Counter | Missions terminées | Par événement |
| `agent.budget_used_cents` | Gauge | Budget consommé | Par pulse |
| `agent.budget_percent` | Gauge | % budget utilisé | Par pulse |
| `agent.active_hours` | Counter | Heures d'activité | Horaire |
| `agent.escalation_count` | Counter | Escalades vers manager | Par événement |

### 3.4 Métriques Organisation

| Métrique | Type | Description | Fréquence |
|----------|------|-------------|-----------|
| `org.velocity` | Gauge | Missions terminées / semaine | Quotidien |
| `org.throughput` | Gauge | Missions en cours | Temps réel |
| `org.total_cost_cents` | Counter | Coût total | Par pulse |
| `org.active_agents` | Gauge | Agents actifs | Temps réel |

---

## 4. Pipeline de Collecte

### 4.1 Collector

```typescript
class MetricsCollector {
  constructor(private db: DrizzleClient, private eventBus: EventBus) {}

  async onPulseCompleted(event: PulseCompletedEvent) {
    const { runId, agentId, organisationId, metrics } = event.payload;

    await this.db.insert(metricsTable).values([
      { time: new Date(), organisationId, metricName: 'pulse.duration_ms', agentId, value: metrics.durationMs },
      { time: new Date(), organisationId, metricName: 'pulse.tokens_input', agentId, value: metrics.tokensInput },
      { time: new Date(), organisationId, metricName: 'pulse.tokens_output', agentId, value: metrics.tokensOutput },
      { time: new Date(), organisationId, metricName: 'pulse.cost_cents', agentId, value: metrics.costCents },
    ]);
  }

  async onMissionCompleted(event: MissionCompletedEvent) {
    const { missionId, organisationId, agentId, startedAt, completedAt } = event.payload;
    const durationMs = completedAt.getTime() - startedAt.getTime();

    await this.db.insert(metricsTable).values([
      { time: new Date(), organisationId, metricName: 'mission.completed', agentId, value: 1 },
      { time: new Date(), organisationId, metricName: 'mission.time_to_complete_ms', agentId, missionId, value: durationMs },
    ]);
  }
}
```

### 4.2 Agrégations Continues (TimescaleDB)

Les agrégations continues sont gérées par TimescaleDB automatiquement (voir `database.md` section 3.6). Les vues matérialisées `metrics_hourly` et `metrics_daily` sont rafraîchies en continu.

---

## 5. API Analytics

### 5.1 Endpoints

| Endpoint | Description | Paramètres |
|----------|-------------|------------|
| `GET /api/v1/organisations/:orgId/analytics/velocity` | Vélocité (missions/semaine) | `range`, `groupBy` |
| `GET /api/v1/organisations/:orgId/analytics/throughput` | Throughput temps réel | `range` |
| `GET /api/v1/organisations/:orgId/analytics/costs` | Coûts détaillés | `range`, `groupBy` (agent/objectif) |
| `GET /api/v1/organisations/:orgId/analytics/agent-activity` | Heatmap activité | `agentId?`, `range` |
| `GET /api/v1/organisations/:orgId/analytics/mission-flow` | Flow CEO → IC | - |
| `GET /api/v1/organisations/:orgId/analytics/mission-stats` | Statistiques missions | `range`, `groupBy` |
| `GET /api/v1/organisations/:orgId/analytics/pulse-stats` | Statistiques pulses | `range`, `agentId?` |

### 5.2 Paramètres Communs

| Paramètre | Type | Valeurs | Description |
|-----------|------|---------|-------------|
| `range` | string | `7d`, `30d`, `90d`, `custom` | Période |
| `from` | ISO date | | Début (si range=custom) |
| `to` | ISO date | | Fin (si range=custom) |
| `groupBy` | string | `agent`, `objectif`, `project`, `day`, `week` | Dimension de groupement |
| `resolution` | string | `hour`, `day`, `week`, `month` | Résolution temporelle |

### 5.3 Exemple de Réponse (Velocity)

```json
{
  "range": { "from": "2026-04-04", "to": "2026-04-11" },
  "resolution": "day",
  "data": [
    { "date": "2026-04-04", "completed": 12, "created": 15, "blocked": 2 },
    { "date": "2026-04-05", "completed": 8, "created": 10, "blocked": 1 },
    ...
  ],
  "summary": {
    "avgCompletedPerWeek": 45,
    "trend": "+12%",
    "trendDirection": "up"
  }
}
```

---

## 6. KPIs Dashboard

### 6.1 Widgets Disponibles

| Widget | Données | Refresh |
|--------|---------|---------|
| **Missions actives** | Count par statut (gauge) | Temps réel (WS) |
| **Vélocité** | Missions terminées / semaine (line chart) | 1 min |
| **Coûts cumulés** | Total et par agent (bar chart) | 5 min |
| **Agents actifs** | Statut en temps réel (cards) | Temps réel (WS) |
| **Heatmap activité** | Grille agent × jour (heatmap) | 1h |
| **Top blockers** | Missions bloquées les plus longues (table) | 5 min |
| **Budget tracker** | % budget par agent (progress bars) | 5 min |
| **Mission flow** | Sankey diagram CEO → IC (graph) | 1h |
| **Recent events** | Feed temps réel (stream) | Temps réel (WS) |

### 6.2 Personnalisation

Les utilisateurs peuvent:
- Réorganiser les widgets (drag-and-drop)
- Masquer/afficher des widgets
- Configurer les plages temporelles par widget
- Sauvegarder des layouts personnalisés

Layout stocké dans `organisation_members.preferences` (JSONB).

---

## 7. Graphe de Dépendances

### 7.1 Données

Le graphe de dépendances visualise les relations entre missions:

```typescript
interface DependencyGraphData {
  nodes: Array<{
    id: string;
    identifier: string;
    title: string;
    status: MissionStatus;
    priority: Priority;
    assigneeId?: string;
  }>;
  edges: Array<{
    source: string;        // mission_id
    target: string;        // depends_on_id
    type: 'finish_to_start' | 'start_to_start' | 'finish_to_finish';
  }>;
  criticalPath: string[];  // IDs des missions sur le chemin critique
}
```

### 7.2 Algorithme Chemin Critique

1. Topological sort des missions par dépendances
2. Forward pass: calcul earliest start/finish
3. Backward pass: calcul latest start/finish
4. Chemin critique: missions où earliest == latest (slack = 0)

---

## 8. Export

### 8.1 Formats Supportés

| Format | Contenu | Usage |
|--------|---------|-------|
| **CSV** | Données tabulaires brutes | Import dans Excel/Sheets |
| **PDF** | Dashboard mis en forme | Rapports clients/management |

### 8.2 API Export

```
POST /api/v1/organisations/:orgId/analytics/export
{
  "format": "pdf",
  "range": "30d",
  "sections": ["velocity", "costs", "agent-activity", "mission-stats"],
  "title": "Rapport mensuel - Avril 2026"
}
```

Génération asynchrone via BullMQ, résultat téléchargeable via URL signée.

---

## 9. Alertes Intelligentes

### 9.1 Règles d'Alerte

| Alerte | Condition | Sévérité | Action |
|--------|-----------|----------|--------|
| Budget critique | Agent > 80% budget | Warning | Notification conseil |
| Budget épuisé | Agent ≥ 100% budget | Critical | Pause agent + notification |
| Mission bloquée | Mission blocked > 24h | Warning | Notification manager |
| Agent inactif | Aucun pulse > 48h (si enabled) | Info | Notification conseil |
| Échec pulse | 3 échecs consécutifs | Warning | Notification manager |
| Vélocité en baisse | -30% vs semaine précédente | Info | Notification conseil |

### 9.2 Implémentation

```typescript
class AlertEngine {
  // Exécuté périodiquement (cron job toutes les 5 minutes)
  async evaluate(organisationId: string): Promise<Alert[]> {
    const rules = await this.getRules(organisationId);
    const alerts: Alert[] = [];

    for (const rule of rules) {
      const value = await this.evaluateCondition(rule);
      if (this.shouldFire(rule, value)) {
        alerts.push(await this.createAlert(rule, value));
      }
    }

    return alerts;
  }
}
```
