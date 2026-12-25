// Reads only the YAML that context.yaml uses, so CI can check it without installing packages.
export const parseContext = (text) => {
  const items = []
  const problems = []
  const reviewed = new Map()
  let topic
  let list
  text.split('\n').forEach((line, index) => {
    const [, newTopic, newList, value, date] =
      line.match(/^(?:([a-z-]+):| {2}(docs|flows|code|tests):| {4}- (\S+)| {2}reviewed: (\d{4}-\d\d-\d\d))$/) ?? []
    if (newTopic) {
      topic = newTopic
      list = undefined
    } else if (date && topic) reviewed.set(topic, index + 1)
    else if (newList && topic) list = newList
    else if (value && list) items.push({ topic, list, value })
    else if (line.trim() && !line.startsWith('#')) problems.push(`context.yaml:${index + 1}: cannot read "${line}"`)
  })
  for (const name of new Set(items.map((i) => i.topic))) {
    if (!reviewed.has(name)) problems.push(`context.yaml: ${name}: needs a line "reviewed: YYYY-MM-DD"`)
  }
  return { items, problems, reviewed }
}
