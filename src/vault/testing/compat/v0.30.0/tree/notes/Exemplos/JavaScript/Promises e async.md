---
id: 01KE70EHG0117T7BT1G64NE3R5
created: 2026-08-12T22:00:00.000Z
---
# Promises e async/await

Uma Promise representa um valor que ainda vai chegar. `async/await` é só uma forma mais legível de esperar por ela.

```js
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms))

async function principal() {
  console.log('começou')
  await espera(200)
  console.log('200 ms depois')
}
principal()
```

> Erros dentro de uma função `async` viram uma Promise rejeitada: use `try/catch` em volta do `await`.

- [ ] Escrever um exemplo com Promise.all e Promise.allSettled @due(2026-12-11) @priority(high)
- [ ] Comparar com callbacks do Node @due(2026-12-16) @priority(low)

Veja também [[Arrays em JavaScript]].
