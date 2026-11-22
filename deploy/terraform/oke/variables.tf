variable "compartment_ocid" {
  type        = string
  description = "Compartment that owns the cluster and its network"
}

variable "region" {
  type    = string
  default = "eu-amsterdam-1"
}

variable "oci_profile" {
  type    = string
  default = "DEFAULT"
}

variable "name" {
  type    = string
  default = "chess-lab"
}

variable "kubernetes_version" {
  type    = string
  default = "v1.37.1"
}

variable "api_allowed_cidr" {
  type        = string
  description = "CIDR allowed to reach the public Kubernetes API endpoint on 6443"
}

variable "vcn_cidr" {
  type    = string
  default = "10.0.0.0/16"
}

variable "pods_cidr" {
  type    = string
  default = "10.244.0.0/16"
}

variable "services_cidr" {
  type    = string
  default = "10.96.0.0/16"
}

variable "node_count" {
  type    = number
  default = 2
}

variable "node_shape" {
  type    = string
  default = "VM.Standard.A1.Flex"
}

variable "node_ocpus" {
  type    = number
  default = 2
}

variable "node_memory_gbs" {
  type    = number
  default = 12
}

variable "node_boot_volume_gbs" {
  type    = number
  default = 50
}
