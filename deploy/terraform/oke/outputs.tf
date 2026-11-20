output "cluster_id" {
  value = oci_containerengine_cluster.this.id
}

output "cluster_type" {
  value = oci_containerengine_cluster.this.type
}

output "node_image" {
  value = local.node_image_id
}

output "kubeconfig_command" {
  value = "oci ce cluster create-kubeconfig --cluster-id ${oci_containerengine_cluster.this.id} --region ${var.region} --token-version 2.0.0 --kube-endpoint PUBLIC_ENDPOINT --file $HOME/.kube/config"
}
