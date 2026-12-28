# Log output

Generates a random string on startup and prints it with a timestamp every 5 seconds.

## Run (k3d)

Run these inside the `log_output` directory:

    docker build -t log-output:1.1 .
    k3d image import log-output:1.1
    kubectl apply -f manifests/deployment.yaml
    kubectl logs -f deployment/log-output

If your k3d cluster has a custom name, add `-c <cluster-name>` to the import command.
