// A large synthetic board, made in code instead of kept as a multi-megabyte file: `nodes` sticky
// notes in a grid (40 per row) and `edges` arrows, each from a note to the next one. The text is in
// the stable layout formatBoard writes, so reading and writing it gives the same bytes back.

function id(prefix: string, at: number): string {
  return `${prefix}${String(at).padStart(15, '0')}`
}

export function bigBoardText(nodes: number, edges = 0): string {
  const nodeLines: string[] = []
  for (let at = 0; at < nodes; at++) {
    const x = (at % 40) * 260
    const y = Math.floor(at / 40) * 220
    nodeLines.push(
      `\t\t{"id":"${id('n', at)}","type":"text","text":"Ideia ${String(at + 1)}","x":${String(x)},"y":${String(y)},"width":200,"height":160,"color":"${String((at % 6) + 1)}","iztu":{"kind":"sticky","size":"m"}}`,
    )
  }
  const edgeLines: string[] = []
  for (let at = 0; at < edges; at++) {
    const from = at % nodes
    const to = (at + 1) % nodes
    edgeLines.push(
      `\t\t{"id":"${id('e', at)}","fromNode":"${id('n', from)}","fromSide":"right","toNode":"${id('n', to)}","toSide":"left"}`,
    )
  }
  const list = (key: string, lines: string[]): string =>
    lines.length === 0 ? `\t"${key}":[]` : `\t"${key}":[\n${lines.join(',\n')}\n\t]`
  return `{\n${list('nodes', nodeLines)},\n${list('edges', edgeLines)}\n}\n`
}
