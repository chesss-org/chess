{{- define "bootstrap.value" -}}
{{- $secret := lookup "v1" "Secret" .namespace .name | default dict -}}
{{- $current := dig "data" .key "" $secret -}}
{{- if $current -}}
{{- $current | b64dec -}}
{{- else -}}
{{- .generate -}}
{{- end -}}
{{- end -}}

{{- define "bootstrap.keep" -}}
annotations:
  helm.sh/resource-policy: keep
{{- end -}}
