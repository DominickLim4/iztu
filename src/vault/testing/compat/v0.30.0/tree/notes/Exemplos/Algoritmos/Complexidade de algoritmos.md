---
id: 01KE70EHG04K3RYB4FBVZPX833
created: 2026-07-03T22:00:00.000Z
---
# Complexidade de algoritmos

A notação O descreve como o custo cresce com o tamanho da entrada, ignorando constantes.

| Notação | Nome | Exemplo |
| --- | --- | --- |
| `O(1)` | constante | acessar `xs[i]` |
| `O(log n)` | logarítmica | [[Busca binária]] |
| `O(n)` | linear | percorrer uma lista |
| `O(n log n)` | linearítmica | ordenar |
| `O(n²)` | quadrática | dois laços aninhados |

Regra prática: com `n = 10⁵`, um algoritmo `O(n²)` já fica lento demais para um juiz online.

Próximos: [[Pilhas e filas]], [[Grafos]].
