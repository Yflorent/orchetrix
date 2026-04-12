# ADR-008: Terminologie Métier Orchestrix

**Statut:** Accepté
**Date:** 2026-04-12
**Décideurs:** Software Architect

## Contexte

Les plateformes d'orchestration d'agents IA utilisent un vocabulaire hérité du développement logiciel (issue, task, heartbeat, checkout, skill). Ce jargon technique constitue une barrière d'entrée pour les profils non-techniques (product managers, dirigeants, opérations) qui sont pourtant les utilisateurs cibles d'Orchestrix.

Orchestrix vise un public plus large que les développeurs : agences digitales, équipes produit, opérations. La terminologie doit refléter des concepts métier compréhensibles sans contexte technique.

## Décision

Adopter une terminologie propre à Orchestrix, inspirée du vocabulaire organisationnel et managérial, pour tous les concepts exposés dans l'interface utilisateur, l'API publique et la documentation.

### Mapping de terminologie

| Concept Orchestrix | Remplace | Justification |
|-------------------|----------|---------------|
| **Organisation** | Company | Terme neutre et universel, couvre startups, agences et entreprises |
| **Conseil** | Board | Évoque un organe de gouvernance, pas un plateau de jeu |
| **Pulse** | Heartbeat | Dynamique et actif — un pulse est une impulsion, pas un simple signe de vie |
| **Mission** | Issue/Task | Connotation d'objectif et de responsabilité, pas de problème à résoudre |
| **Prise en charge** | Checkout | Explicite en français — l'agent prend la responsabilité du travail |
| **Capacité** | Skill | Terme professionnel standard, immédiatement compris |
| **Objectif** | Goal | Direct et sans ambiguïté |
| **Agent** | Agent | Conservé tel quel — déjà compris par tous les publics |

### Règles d'application

1. **Interface utilisateur** : toujours utiliser la terminologie Orchestrix
2. **API publique** (`/api/v1/`) : utiliser les termes Orchestrix dans les URLs et les réponses JSON (`/missions`, `/pulses`, `/capacites`)
3. **Documentation** : termes Orchestrix avec la correspondance technique entre parenthèses à la première occurrence
4. **Code interne** : libre d'utiliser l'un ou l'autre selon la clarté, avec commentaire si ambigu
5. **Bilingue** : les termes Orchestrix sont identiques en français et en anglais (Organisation, Mission, Pulse, Agent sont déjà internationaux)

## Alternatives Considérées

- **Garder la terminologie standard** (issue, task, heartbeat) : familier pour les développeurs mais aliénant pour le public cible élargi
- **Traduction littérale** (tâche, battement de cœur) : perd la dimension métier et la cohérence de marque
- **Métaphore unique** (ex: terminologie militaire ou sportive) : trop connoté, risque de malentendu culturel

## Conséquences

### Positives
- Différenciation immédiate face aux concurrents
- Accessibilité pour les profils non-techniques
- Cohérence de marque forte
- Termes naturellement bilingues FR/EN

### Négatives
- Courbe d'apprentissage pour les utilisateurs venant de Paperclip/CrewAI
- Mapping mental nécessaire lors de la lecture du code interne vs l'API publique
- Documentation technique doit systématiquement référencer les deux vocabulaires

### Atténuation
- Glossaire accessible depuis l'application (tooltip + page dédiée)
- Guide de migration pour les utilisateurs existants
- ADR comme référence pour les contributeurs
