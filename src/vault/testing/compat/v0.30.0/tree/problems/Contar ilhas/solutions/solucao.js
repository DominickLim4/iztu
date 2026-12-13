function contarIlhas(grade) {
  const linhas = grade.length
  const colunas = grade[0]?.length ?? 0
  const visto = grade.map((linha) => linha.map(() => false))
  let ilhas = 0
  for (let i = 0; i < linhas; i++) {
    for (let j = 0; j < colunas; j++) {
      if (grade[i][j] !== '1' || visto[i][j]) continue
      ilhas++
      const pilha = [[i, j]]
      visto[i][j] = true
      while (pilha.length > 0) {
        const [a, b] = pilha.pop()
        for (const [da, db] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const x = a + da
          const y = b + db
          if (x >= 0 && y >= 0 && x < linhas && y < colunas && grade[x][y] === '1' && !visto[x][y]) {
            visto[x][y] = true
            pilha.push([x, y])
          }
        }
      }
    }
  }
  return ilhas
}
