#!/bin/sh
set -eu

ES_URL="${ES_URL:-http://localhost:9200}"
ES_USER="${ES_USER:-}"
ES_PASSWORD="${ES_PASSWORD:-}"
ES_REPLICAS="${ES_REPLICAS:-1}"

es() {
  method=$1 path=$2 body=$3
  if [ -n "$ES_USER" ]; then
    curl -fsS -u "$ES_USER:$ES_PASSWORD" -X "$method" "$ES_URL$path" -H 'Content-Type: application/json' -d "$body"
  else
    curl -fsS -X "$method" "$ES_URL$path" -H 'Content-Type: application/json' -d "$body"
  fi
  echo
}

policy() {
  name=$1 rollover_age=$2 delete_after=$3
  es PUT "/_ilm/policy/$name" "{
    \"policy\": {
      \"phases\": {
        \"hot\": { \"actions\": { \"rollover\": { \"max_age\": \"$rollover_age\", \"max_primary_shard_size\": \"10gb\" } } },
        \"delete\": { \"min_age\": \"$delete_after\", \"actions\": { \"delete\": {} } }
      }
    }
  }"
}

custom_template() {
  name=$1 policy_name=$2
  es PUT "/_component_template/$name" "{
    \"template\": { \"settings\": { \"index.lifecycle.name\": \"$policy_name\", \"index.number_of_replicas\": $ES_REPLICAS } }
  }"
}

if [ -n "${KIBANA_SYSTEM_PASSWORD:-}" ]; then
  es POST "/_security/user/kibana_system/_password" "{ \"password\": \"$KIBANA_SYSTEM_PASSWORD\" }"
fi

if [ -n "${OTEL_WRITER_PASSWORD:-}" ]; then
  es PUT "/_security/role/otel_writer" '{
    "cluster": ["monitor"],
    "indices": [{ "names": ["logs-*", "metrics-*", "traces-*"], "privileges": ["auto_configure", "create_doc"] }]
  }'
  es PUT "/_security/user/otel-writer" "{ \"password\": \"$OTEL_WRITER_PASSWORD\", \"roles\": [\"otel_writer\"] }"
fi

policy chess-logs 1d 7d
policy chess-traces 1d 3d
policy chess-metrics 1d 15d

custom_template logs-otel@custom chess-logs
custom_template traces-otel@custom chess-traces
custom_template metrics-otel@custom chess-metrics

es PUT "/_index_template/chess-alerts-history" "{
  \"index_patterns\": [\"chess-alerts-history\"],
  \"priority\": 200,
  \"template\": {
    \"settings\": { \"index.number_of_replicas\": $ES_REPLICAS, \"index.number_of_shards\": 1 },
    \"mappings\": {
      \"dynamic\": false,
      \"properties\": {
        \"@timestamp\": { \"type\": \"date\" },
        \"rule\": { \"type\": \"keyword\" },
        \"rule_id\": { \"type\": \"keyword\" },
        \"alert_id\": { \"type\": \"keyword\" },
        \"action_group\": { \"type\": \"keyword\" },
        \"severity\": { \"type\": \"keyword\" },
        \"summary\": { \"type\": \"text\" },
        \"message\": { \"type\": \"text\" }
      }
    }
  }
}"
