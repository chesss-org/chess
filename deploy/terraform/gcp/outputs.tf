output "cluster_name" {
  value = google_container_cluster.this.name
}

output "cluster_endpoint" {
  value = google_container_cluster.this.endpoint
}

output "cluster_version" {
  value = google_container_cluster.this.master_version
}

output "node_service_account" {
  value = google_service_account.nodes.email
}

output "kubeconfig_command" {
  value = "gcloud container clusters get-credentials ${google_container_cluster.this.name} --zone ${var.gcp_zone} --project ${var.gcp_project}"
}

output "secrets" {
  value = [for s in google_secret_manager_secret.this : s.secret_id]
}
