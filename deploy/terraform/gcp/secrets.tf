locals {
  eso_principal = "principal://iam.googleapis.com/projects/${data.google_project.this.number}/locations/global/workloadIdentityPools/${var.gcp_project}.svc.id.goog/subject/ns/${var.eso_namespace}/sa/${var.eso_service_account}"

  cluster_secrets = toset(["chess-third-party", "ghcr-pull"])
  manual_secrets  = toset(["argocd-repo-key"])
}

data "google_project" "this" {
  project_id = var.gcp_project
}

resource "google_secret_manager_secret" "this" {
  for_each = setunion(local.cluster_secrets, local.manual_secrets)

  secret_id = each.value

  replication {
    user_managed {
      replicas {
        location = var.gcp_region
      }
    }
  }

  depends_on = [google_project_service.this]
}

resource "google_secret_manager_secret_iam_member" "eso" {
  for_each = local.cluster_secrets

  secret_id = google_secret_manager_secret.this[each.value].id
  role      = "roles/secretmanager.secretAccessor"
  member    = local.eso_principal

  depends_on = [google_container_cluster.this]
}
