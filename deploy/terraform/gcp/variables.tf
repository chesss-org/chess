variable "gcp_project" {
  type    = string
  default = "project-6385322c-6c88-4e0e-b28"
}

variable "gcp_region" {
  type    = string
  default = "europe-west4"
}

variable "gcp_zone" {
  type        = string
  description = "Zone of the zonal control plane and its nodes"
  default     = "europe-west4-a"
}

variable "name" {
  type    = string
  default = "chess-dev"
}

variable "api_allowed_cidr" {
  type        = string
  description = "CIDR allowed to reach the public Kubernetes API endpoint"
}

variable "release_channel" {
  type    = string
  default = "REGULAR"
}

variable "nodes_cidr" {
  type    = string
  default = "10.10.0.0/20"
}

variable "pods_cidr" {
  type    = string
  default = "10.20.0.0/16"
}

variable "services_cidr" {
  type    = string
  default = "10.30.0.0/20"
}

variable "node_count" {
  type    = number
  default = 2
}

variable "node_machine_type" {
  type    = string
  default = "e2-standard-2"
}

variable "node_spot" {
  type    = bool
  default = true
}

variable "node_disk_type" {
  type    = string
  default = "pd-standard"
}

variable "node_disk_gbs" {
  type    = number
  default = 50
}

variable "eso_namespace" {
  type    = string
  default = "external-secrets"
}

variable "eso_service_account" {
  type    = string
  default = "external-secrets"
}
