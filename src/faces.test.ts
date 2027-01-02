import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { assert, test } from 'orca/testing'
import { ownFaces, place, smallFace } from './faces'
import { parseFaces } from './projects'

/** A 2 x 2 red PNG with one see-through corner. */
const TINY = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAE0lEQVR4nGP4z8DwH4QZwAQQAABCzwX7egQgQwAAAABJRU5ErkJggg==', 'base64')

test('a bot’s picture is made a small PNG, which reads back the same', () => {
  const face = smallFace(TINY)
  assert.ok(face?.startsWith('data:image/png;base64,'))
  const again = Buffer.from(face!.split(',')[1], 'base64')
  assert.equal(again.readUInt32BE(16), 64)
  assert.equal(smallFace(again), face)
  assert.equal(smallFace(Buffer.from('not a picture, whatever its name says it is')), null)
})

test('pictures come from the bots’ folders; one of Orca’s drawings has none', async () => {
  const was = place.root
  place.root = await mkdtemp(`${tmpdir()}/captain-faces-`)
  try {
    for (const [name, avatar] of [['ada', 'upload:1'], ['mo', 'fox']]) {
      await mkdir(`${place.root}/${name}`)
      await writeFile(`${place.root}/${name}/bot.json`, JSON.stringify({ id: `id-${name}`, avatar }))
      await writeFile(`${place.root}/${name}/avatar.png`, TINY)
    }
    await mkdir(`${place.root}/empty`)
    assert.deepEqual(Object.keys(await ownFaces()), ['id-ada'])
  } finally {
    await rm(place.root, { recursive: true, force: true })
    place.root = was
  }
  assert.deepEqual(await ownFaces().then(() => parseFaces({ a: smallFace(TINY), b: 'data:image/svg+xml;base64,AAAA', c: 4 })), { a: smallFace(TINY) })
})
