// Reads only the YAML that context.yaml uses, so CI can check it without installing packages.
export const parseContext = (text) => {
  const items = []
  const problems = []
  let topic
  let list
  text.split('\n').forEach((line, index) => {
    const [, newTopic, newList, value] = line.match(/^(?:([a-z-]+):| {2}(docs|flows|code|tests):| {4}- (\S+))$/) ?? []
    if (newTopic) {
      topic = newTopic
      list = undefined
    } else if (newList && topic) list = newList
    else if (value && list) items.push({ topic, list, value })
    else if (line.trim() && !line.startsWith('#')) problems.push(`context.yaml:${index + 1}: cannot read "${line}"`)
  })
  return { items, problems }
}
