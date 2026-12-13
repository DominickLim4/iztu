---
id: 01KE70EHG0GV565RP6C92KS793
created: 2026-07-13T22:00:00.000Z
---
# Busca binária

Acha um valor numa lista **ordenada** olhando o meio e descartando metade a cada passo: `O(log n)`.

```python
def busca(xs, alvo):
    lo, hi = 0, len(xs) - 1
    while lo <= hi:
        meio = (lo + hi) // 2
        if xs[meio] == alvo:
            return meio
        if xs[meio] < alvo:
            lo = meio + 1
        else:
            hi = meio - 1
    return -1

busca([1, 3, 5, 7, 9, 11], 7)
```

Cuidado com o laço infinito quando `lo` e `hi` não se movem. Ver [[Complexidade de algoritmos]].

- [ ] Resolver a variação "primeira posição maior ou igual ao alvo" @due(2026-12-06) @priority(high)
