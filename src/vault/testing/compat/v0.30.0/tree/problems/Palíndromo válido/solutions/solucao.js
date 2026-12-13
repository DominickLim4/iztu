function ehPalindromo(texto) {
  const limpo = texto
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
  let i = 0
  let j = limpo.length - 1
  while (i < j) {
    if (limpo[i] !== limpo[j]) return false
    i++
    j--
  }
  return true
}
