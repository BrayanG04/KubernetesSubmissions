# KubernetesSubmissions

Exercises for the DevOps with Kubernetes course (University of Helsinki).

## Exercises

### Chapter 2
- [1.1.](https://github.com/BrayanG04/KubernetesSubmissions/tree/1.1/log_output)
- [1.2.](https://github.com/BrayanG04/KubernetesSubmissions/tree/1.2/todo_app)
- [1.3.](https://github.com/BrayanG04/KubernetesSubmissions/tree/1.3/log_output)
- [1.4.](https://github.com/BrayanG04/KubernetesSubmissions/tree/1.4/todo_app)
- [1.5.](https://github.com/BrayanG04/KubernetesSubmissions/tree/1.5/todo_app)
- [1.6.](https://github.com/BrayanG04/KubernetesSubmissions/tree/1.6/todo_app)
- [1.7.](https://github.com/BrayanG04/KubernetesSubmissions/tree/1.7/log_output)
- [1.8.](https://github.com/BrayanG04/KubernetesSubmissions/tree/1.8/todo_app)
- [1.9.](https://github.com/BrayanG04/KubernetesSubmissions/tree/1.9/ping_pong)
- [1.10.](https://github.com/BrayanG04/KubernetesSubmissions/tree/1.10/log_output)
- [1.11.](https://github.com/BrayanG04/KubernetesSubmissions/tree/1.11/persistent_storage)
- [1.12.](https://github.com/BrayanG04/KubernetesSubmissions/tree/1.12/todo_app)
- [1.13.](https://github.com/BrayanG04/KubernetesSubmissions/tree/1.13/todo_app)

### Chapter 3

- [2.1.](https://github.com/BrayanG04/KubernetesSubmissions/tree/2.1/ping_pong)
- [2.2.](https://github.com/BrayanG04/KubernetesSubmissions/tree/2.2/todo_backend)
- [2.3.](https://github.com/BrayanG04/KubernetesSubmissions/tree/2.3/namespaces)
- [2.4.](https://github.com/BrayanG04/KubernetesSubmissions/tree/2.4/namespaces)
- [2.5.](https://github.com/BrayanG04/KubernetesSubmissions/tree/2.5/log_output)
- [2.6.](https://github.com/BrayanG04/KubernetesSubmissions/tree/2.6/todo_app)
- [2.7.](https://github.com/BrayanG04/KubernetesSubmissions/tree/2.7/ping_pong)
- [2.8.](https://github.com/BrayanG04/KubernetesSubmissions/tree/2.8/todo_backend)
- [2.9.](https://github.com/BrayanG04/KubernetesSubmissions/tree/2.9/todo_backend)

### Chapter 4

- [3.1.](https://github.com/BrayanG04/KubernetesSubmissions/tree/3.1/ping_pong)
- [3.2.](https://github.com/BrayanG04/KubernetesSubmissions/tree/3.2/log_output)
- [3.3.](https://github.com/BrayanG04/KubernetesSubmissions/tree/3.3/log_output)
- [3.4.](https://github.com/BrayanG04/KubernetesSubmissions/tree/3.4/ping_pong)
- [3.5.](https://github.com/BrayanG04/KubernetesSubmissions/tree/3.5/dwk-environments)
- [3.6.](https://github.com/BrayanG04/KubernetesSubmissions/tree/3.6/dwk-environments)
- [3.7.](https://github.com/BrayanG04/KubernetesSubmissions/tree/3.7/dwk-environments)
- [3.8.](https://github.com/BrayanG04/KubernetesSubmissions/tree/3.8/.github/workflows)

## 3.9. DBaaS vs DIY PostgreSQL

| Area | PostgreSQL on GKE with PVCs (DIY) | Google Cloud SQL (DBaaS) |
|---|---|---|
| Initial setup | Requires a PostgreSQL image, Kubernetes manifests, a PersistentVolumeClaim, Secrets, and service configuration. The cluster provisions and attaches storage, but the database still needs to be deployed and configured. | Requires creating a Cloud SQL instance, configuring users and databases, and connecting the application with suitable credentials and network access. The database server itself does not need to be deployed in Kubernetes. |
| Costs | Uses GKE nodes and persistent disk storage. It can be less expensive for a small, simple setup, but the cluster must remain available and operational work takes time. High availability and backups add more resources and configuration. | Billed separately for the managed database instance, storage, and backups. The cost is usually higher than a minimal DIY database, but includes managed database operations. |
| Maintenance | The team is responsible for PostgreSQL upgrades, configuration, monitoring, recovery, and handling pod or node failures. A PVC preserves data across pod restarts, but it does not make the database highly available by itself. | Google manages the database infrastructure, routine maintenance options, and many failure-recovery tasks. The application team still manages schema changes, users, access, and database performance. |
| Backups and recovery | Backups must be designed and operated by the team, for example with PostgreSQL tools or scheduled backup jobs. PVC snapshots may help, but require separate setup and a tested restore process. | Automated backups and point-in-time recovery can be configured through Cloud SQL. Restoring is generally simpler to operate, although retention and backup storage affect cost. |

DIY PostgreSQL provides more control and can suit learning or workloads where the team is ready to operate the database. Cloud SQL reduces database administration work and provides managed backup and recovery features, at an additional service cost. The right choice depends on the required availability, recovery targets, budget, and the team's capacity to maintain PostgreSQL.


### Chapter 4

- [3.9.](https://github.com/BrayanG04/KubernetesSubmissions/tree/3.9/README.md)
- [3.10.](https://github.com/BrayanG04/KubernetesSubmissions/tree/3.10/todo_backend)
- [3.11.](https://github.com/BrayanG04/KubernetesSubmissions/tree/3.11/todo_backend)
- [3.12.](https://github.com/BrayanG04/KubernetesSubmissions/tree/3.12/todo_backend)
![Log de creación de un todo](screenshots/3.12-todo-created.png)

### Chapter 5

- [4.1.](https://github.com/BrayanG04/KubernetesSubmissions/tree/4.1/ping_pong)
- [4.2.](https://github.com/BrayanG04/KubernetesSubmissions/tree/4.2/todo_app)
- [4.3.](https://github.com/BrayanG04/KubernetesSubmissions/tree/4.3/monitoring)
- [4.4.](https://github.com/BrayanG04/KubernetesSubmissions/tree/4.4/ping_pong)
- [4.5.](https://github.com/BrayanG04/KubernetesSubmissions/tree/4.5/todo_app)
- [4.6.](https://github.com/BrayanG04/KubernetesSubmissions/tree/4.6/todo_broadcaster)
- [4.7.](https://github.com/BrayanG04/KubernetesSubmissions/tree/4.7/log_output)
- [4.8.](https://github.com/BrayanG04/KubernetesSubmissions/tree/4.8/.github/workflows)
- [4.9.](https://github.com/BrayanG04/KubernetesSubmissions/tree/4.9/overlays)
- [4.10.](https://github.com/BrayanG04/KubernetesSubmissions/tree/4.10/overlays)

### Chapter 6

- [5.1.](https://github.com/BrayanG04/KubernetesSubmissions/tree/5.1)
- [5.2.](https://github.com/BrayanG04/KubernetesSubmissions/tree/5.2/)
- [5.3.](https://github.com/BrayanG04/KubernetesSubmissions/tree/5.3/)
- [5.4.](https://github.com/BrayanG04/KubernetesSubmissions/tree/5.4/)
- [5.6.](https://github.com/BrayanG04/KubernetesSubmissions/tree/5.6/)
- [5.7.](https://github.com/BrayanG04/KubernetesSubmissions/tree/5.7/)
- [5.8.](https://github.com/BrayanG04/KubernetesSubmissions/tree/5.8/)
