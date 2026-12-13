---
type: post
id: 01KE70EHG0EVJD6VYGC6CRVTVR
created: 2026-11-28T23:00:00.000Z
title: "O que aprendi resolvendo problemas de algoritmos"
date: 2026-11-28
labels: ["algoritmos","python"]
draft: false
---
Três padrões resolvem a maior parte dos problemas fáceis e médios:

- **Mapa de complementos** (Soma de dois);
- **Pilha** (Parênteses balanceados);
- **BFS ou DFS numa grade** (Contar ilhas).

```python
def soma_de_dois(nums, alvo):
    vistos = {}
    for i, x in enumerate(nums):
        if alvo - x in vistos:
            return [vistos[alvo - x], i]
        vistos[x] = i
```

Errar os casos de borda continua sendo meu ponto fraco.
