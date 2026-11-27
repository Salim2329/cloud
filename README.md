# Compteur de visites : Docker, Docker Compose et Kubernetes

Mini-projet Virtualisation et Cloud Computing (Proposition 2 : conteneurisation et orchestration).

Application micro-services de trois composants, déployée localement avec Docker Compose puis sur Kubernetes (Minikube).

| Service | Technologie | Rôle |
|---|---|---|
| `front` | Nginx 1.27 (Alpine) | Sert la page web et redirige `/api/` vers l'API (reverse proxy) |
| `api` | Node.js 20 + Express | Incrémente et lit le compteur ; renvoie le nom du conteneur ou du pod qui a répondu |
| `redis` | Redis 7 (Alpine) | Stocke le compteur, avec persistance sur disque |

## Architecture

```
Navigateur
    |
    v   (8080 avec Compose / NodePort 30080 avec Kubernetes)
+---------+      +------------------+      +---------+
|  front  | ---> |  api (N copies)  | ---> |  redis  |
|  Nginx  |      |  Node.js         |      | +volume |
+---------+      +------------------+      +---------+
  réseau frontend <------> réseau backend
```

## Structure du projet

```
cloud/
├── README.md
├── docker-compose.yml        # orchestration locale (3 services, 2 réseaux, 1 volume)
├── api/
│   ├── Dockerfile            # multi-stage, node:20-alpine, utilisateur non root
│   ├── server.js             # routes /api/visits et /health
│   ├── package.json
│   └── .dockerignore
├── front/
│   ├── Dockerfile            # nginx:1.27-alpine
│   ├── nginx.conf            # fichiers statiques + reverse proxy vers api:3000
│   ├── index.html
│   └── .dockerignore
└── k8s/
    ├── redis.yaml            # PVC + Deployment (Recreate) + Service ClusterIP
    ├── api.yaml              # Deployment (2 réplicas, probes) + Service ClusterIP
    └── front.yaml            # Deployment + Service NodePort (30080)
```

## Prérequis

- Docker Desktop (lancé)
- Minikube
- kubectl

Installation de Minikube et kubectl sous Windows (puis rouvrir le terminal) :

```bat
winget install Kubernetes.minikube
winget install Kubernetes.kubectl
```

Vérification (noter les versions utilisées dans le rapport) :

```bat
docker --version
minikube version
kubectl version --client
```

Ressources conseillées pour Docker Desktop : au moins 2 CPU et 4 Go de RAM.

## Partie 1 : démarrage avec Docker Compose

Depuis la racine du projet :

```bat
docker compose up -d --build
docker compose ps
```

Résultat attendu : les 3 services sont `running` (Redis en `healthy`).
Ouvrir http://localhost:8080 : la page affiche le compteur, qui augmente à chaque rafraîchissement.

### Test de persistance

```bat
docker compose down
docker compose up -d
```

Recharger la page : le compteur continue à sa dernière valeur (le volume `redis-data` a été conservé).

### Commandes utiles

```bat
docker compose logs -f api     # logs de l'API en direct
docker volume ls               # volume redis-data
docker network ls              # réseaux frontend et backend
docker images                  # tailles des images
```

### Arrêt

```bat
docker compose down            # garde le volume
docker compose down -v         # supprime aussi le volume (compteur remis à zéro)
```

## Partie 2 : déploiement sur Kubernetes (Minikube)

Arrêter d'abord Compose pour libérer les ressources :

```bat
docker compose down
```

### 1. Construire les images

Les images portent les tags `visites-api:1.0` et `visites-front:1.0` (définis dans `docker-compose.yml`) :

```bat
docker compose build
docker images
```

### 2. Démarrer le cluster

```bat
minikube start --driver=docker
kubectl get nodes
```

Attendre que le nœud `minikube` passe de `NotReady` à `Ready` (1 à 2 minutes).

### 3. Charger les images dans Minikube

Minikube a son propre stock d'images, distinct de celui de Docker Desktop :

```bat
minikube image load visites-api:1.0
minikube image load visites-front:1.0
minikube image ls
```

### 4. Déployer

```bat
kubectl apply -f k8s/
kubectl get pods
```

Résultat attendu : 4 pods `Running` en `1/1` (2 `api`, 1 `front`, 1 `redis`).

```bat
kubectl get svc
kubectl get pvc
```

### 5. Accéder à l'application

```bat
minikube service front --url
```

Copier l'URL affichée dans le navigateur. **Laisser cette fenêtre ouverte** : avec le driver Docker sous Windows, le tunnel se ferme avec elle.

Rafraîchir plusieurs fois : le champ « Servi par » alterne entre les pods de l'API (répartition de charge).

## Tests

### Scalabilité

```bat
kubectl scale deployment api --replicas=5
kubectl get pods
```

Les nouveaux pods passent à `Running` en quelques secondes. Pour revenir à l'état initial :

```bat
kubectl scale deployment api --replicas=2
```

### Auto-réparation

```bat
kubectl delete pod <nom-d-un-pod-api>
kubectl get pods
```

Le Deployment recrée immédiatement un pod pour retrouver le nombre de réplicas demandé.

### Persistance des données

```bat
kubectl delete pod <nom-du-pod-redis>
kubectl get pods
```

Une fois le nouveau pod Redis `1/1 Running`, rafraîchir la page : le compteur continue (les données sont sur le PersistentVolumeClaim).

## Nettoyage

```bat
kubectl delete -f k8s/
minikube stop              # arrêter le cluster
minikube delete            # supprimer le cluster
docker compose down -v     # supprimer conteneurs et volume Compose
```

## Dépannage

| Symptôme | Cause probable | Solution |
|---|---|---|
| `failed to read dockerfile: no such file` | `docker build` lancé dans le mauvais dossier | Se placer dans `api/` ou `front/` (ou utiliser `docker compose build` à la racine) |
| Nœud Minikube `NotReady` juste après le démarrage | Le réseau du cluster s'initialise | Attendre 1 à 2 minutes, puis `kubectl get nodes` |
| Pod en `ImagePullBackOff` ou `ErrImageNeverPull` | Image absente de Minikube | `minikube image ls`, puis `minikube image load ...` |
| Pods `api` en `CrashLoopBackOff` | Voir `kubectl logs <pod>` ; cause déjà rencontrée : variable `REDIS_PORT` injectée par Kubernetes | `enableServiceLinks: false` et `REDIS_PORT` fixé dans `k8s/api.yaml` (déjà appliqué) |
| Page « Erreur » juste après la suppression du pod Redis | Le pod redémarre | Attendre qu'il soit `1/1 Running` |
| Port 8080 déjà utilisé | Compose ou un autre conteneur tourne encore | `docker compose down` ou `docker ps` |
| L'URL de `minikube service` ne répond plus | La fenêtre du tunnel a été fermée | Relancer `minikube service front --url` |

Commandes de diagnostic générales :

```bat
kubectl describe pod <nom-du-pod>
kubectl logs <nom-du-pod>
docker compose logs
```

## Choix techniques

- **Multi-stage build** pour l'API : l'image finale ne contient que les dépendances et le code.
- **Images Alpine** à versions fixées (`node:20-alpine`, `nginx:1.27-alpine`, `redis:7-alpine`) pour la légèreté et la reproductibilité.
- **Utilisateur non root** (`USER node`) dans l'image de l'API.
- **Deux réseaux** avec Compose : Nginx ne peut pas joindre Redis directement.
- **Mêmes noms de services** (`api`, `redis`) dans Compose et Kubernetes : `nginx.conf` n'a jamais besoin de changer.
- **Configuration par variables d'environnement** : la même image fonctionne partout.
- **Minikube** plutôt qu'ECS : fonctionnement local, sans coût ni restrictions d'AWS Academy.

## Limites et améliorations possibles

- Une seule instance Redis (pas de haute disponibilité : Sentinel ou Cluster à envisager).
- Scalabilité manuelle ; un HorizontalPodAutoscaler permettrait un scaling automatique selon le CPU.
- Pas d'Ingress ni de HTTPS (accès par NodePort).
- Images locales uniquement ; un registre (Docker Hub, Amazon ECR) faciliterait un déploiement sur EKS ou ECS.
- Pas de Secrets Kubernetes ni de NetworkPolicy.
