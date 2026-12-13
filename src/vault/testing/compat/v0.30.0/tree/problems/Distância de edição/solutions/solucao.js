function distancia(a, b) {
  const linha = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    let diagonal = linha[0]
    linha[0] = i
    for (let j = 1; j <= b.length; j++) {
      const acima = linha[j]
      linha[j] = a[i - 1] === b[j - 1] ? diagonal : 1 + Math.min(diagonal, acima, linha[j - 1])
      diagonal = acima
    }
  }
  return linha[b.length]
}
