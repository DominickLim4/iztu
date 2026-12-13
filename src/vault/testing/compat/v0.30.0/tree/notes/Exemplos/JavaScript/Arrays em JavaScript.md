---
id: 01KE70EHG05RH1KTJD1V5NGEJE
created: 2026-08-17T22:00:00.000Z
---
# Arrays em JavaScript

Os métodos que mais uso, todos sem alterar o array original:

```js
const xs = [5, 1, 4, 2, 3]
console.log(xs.map((x) => x * 2))
console.log(xs.filter((x) => x % 2 === 1))
console.log(xs.reduce((soma, x) => soma + x, 0))
console.log(xs.toSorted((a, b) => a - b))
```

| Método | Devolve | Altera o original? |
| --- | --- | --- |
| `map` | novo array | não |
| `sort` | o mesmo array | **sim** |
| `toSorted` | novo array | não |
| `forEach` | `undefined` | não |

Ligado a [[Promises e async]] quando os itens vêm de uma API.
