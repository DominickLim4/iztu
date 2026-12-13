---
id: 01KE70EHG07F2KG6JYXAJ201EM
created: 2026-07-23T22:00:00.000Z
---
# Grafos

Um grafo é um conjunto de vértices ligados por arestas. Representações comuns: lista de adjacência (grafos esparsos) e matriz (grafos densos).

![[Grafo de exemplo.excalidraw]]

## Busca em largura (BFS)

Visita por camadas usando uma fila; acha o menor caminho em grafos sem pesos. A fila vem de [[Pilhas e filas]].

```python
from collections import deque

def bfs(grafo, origem):
    vistos = {origem}
    fila = deque([origem])
    ordem = []
    while fila:
        v = fila.popleft()
        ordem.append(v)
        for w in grafo[v]:
            if w not in vistos:
                vistos.add(w)
                fila.append(w)
    return ordem

bfs({1: [2, 3], 2: [4, 5], 3: [6], 4: [], 5: [], 6: []}, 1)
```

## Revisão

- [ ] Implementar DFS iterativa com pilha @due(2026-12-10) @priority(high)
- [ ] Estudar Dijkstra e por que falha com pesos negativos @due(2026-12-13) @priority(medium)
- [ ] Ler sobre ordenação topológica @due(2026-12-20)
- [x] Desenhar as camadas da BFS num exemplo
