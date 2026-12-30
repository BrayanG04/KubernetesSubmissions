# Exercise 5.1: DummySite controller

The controller watches namespaced `DummySite` resources. For each site, it downloads the HTML and creates a ConfigMap, an Nginx Deployment, and a ClusterIP Service in the same namespace. Owner references let Kubernetes clean those resources up when the `DummySite` is deleted.

The copied HTML is served at `/`. Access it locally with `kubectl port-forward service/ds-example-site 8080:80 -n default` and open `http://localhost:8080`.

## Build and deploy

Run from the repository root in PowerShell. The image registry matches the current GKE project and Artifact Registry used by this repository.

```powershell
$image = "europe-north1-docker.pkg.dev/kubernetes-519121/dwk-images/dummy-site-controller:5.1"
gcloud auth configure-docker europe-north1-docker.pkg.dev
docker build -t $image ./dummy_site_controller
docker push $image
kubectl apply -f dummy_site_controller/manifests/resourcedefinition.yaml
kubectl apply -f dummy_site_controller/manifests/rbac.yaml
kubectl apply -f dummy_site_controller/manifests/deployment.yaml
kubectl rollout status deployment/dummy-site-controller -n default
kubectl apply -f dummy_site_controller/manifests/dummysite.yaml
kubectl get dummysites,deployments,services,configmaps -n default
```

The `DummySite` URL must be reachable from the controller Pod. This first version copies the HTML document, not every linked image, script, or style file. The Custom Resource is namespaced, while the controller watches all namespaces through its ClusterRole.
