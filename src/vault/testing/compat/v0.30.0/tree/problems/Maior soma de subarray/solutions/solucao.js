function maiorSoma(nums) {
  let atual = 0
  let melhor = -Infinity
  for (const x of nums) {
    atual = Math.max(atual, 0) + x
    melhor = Math.max(melhor, atual)
  }
  return melhor
}
