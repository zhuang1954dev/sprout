import { describe, expect, it } from 'vitest'
import { setNote, setNoteType } from '../core/note'
import { addCanvas, addChild, createFile, replaceCanvas, setNodeWidth, updateContent } from '../core/operations'
import { addRelation, relationsOf, updateRelation } from '../core/relations'
import type { MindFile } from '../core/model'
import { DEFAULT_TAG_COLOR } from '../core/tags'
import { GENERAL_TAG_STYLE, GENERAL_TAG_TYPE } from '../core/tagTypes'
import { exportFileName } from './fileName'
import { blobToDataUrl, buildExport, dataUrlToBlob, imageAssetIds, parseExport, prepareImport } from './jsonFile'

function sampleFile() {
  const file = addCanvas(createFile('主題', 100), '第二張', 100).file
  const canvas = file.canvases[0]
  const { canvas: withChild, nodeId } = addChild(canvas, canvas.rootId, 100)
  const withImages = updateContent(
    withChild,
    nodeId!,
    [
      { type: 'text', text: '子節點' },
      { type: 'formula', latex: 'x^2' },
      { type: 'image', assetId: 'a', width: 40, height: 20 },
      { type: 'image', assetId: 'b', width: 40, height: 20 },
    ],
    100,
  )
  return replaceCanvas(file, updateContent(withImages, canvas.rootId, [{ type: 'image', assetId: 'a', width: 40, height: 20 }], 100))
}

describe('JSON 匯出', () => {
  it('列出用到的圖片，不重複', () => {
    expect(imageAssetIds(sampleFile()).sort()).toEqual(['a', 'b'])
  })

  it('Blob 轉為 data URL', async () => {
    const blob = new Blob([new Uint8Array([0, 1, 255])], { type: 'image/png' })
    expect(await blobToDataUrl(blob)).toBe('data:image/png;base64,AAH/')
  })

  it('匯出內容含完整檔案與圖片，讀不到的圖片略過', async () => {
    const file = sampleFile()
    const blobs: Record<string, Blob> = { a: new Blob(['A'], { type: 'image/png' }) }
    const result = await buildExport(file, async (id) => blobs[id], 500)
    expect(result).toEqual({
      format: 'sprout',
      version: 2,
      exportedAt: 500,
      file,
      assets: { a: 'data:image/png;base64,QQ==' },
    })
    expect(JSON.parse(JSON.stringify(result))).toEqual(result)
  })

  it('檔名去掉不能用的字元', () => {
    expect(exportFileName('a/b:c?', 'json')).toBe('a_b_c_.json')
    expect(exportFileName('  ', 'md')).toBe('未命名.md')
  })
})

describe('JSON 匯入', () => {
  async function exported() {
    const blobs: Record<string, Blob> = {
      a: new Blob(['A'], { type: 'image/png' }),
      b: new Blob(['B'], { type: 'image/jpeg' }),
    }
    return buildExport(sampleFile(), async (id) => blobs[id], 500)
  }

  it('匯入的檔案不放資料夾、不釘選', async () => {
    const data = await exported()
    const organized = { ...data, file: { ...data.file, folderId: 'f1', pinned: true, organizedAt: 600 } }
    const { file } = prepareImport(organized, () => 'x' + Math.random(), 900)
    expect('folderId' in file || 'pinned' in file || 'organizedAt' in file).toBe(false)
  })

  it('匯出再解析，內容完全一致', async () => {
    const data = await exported()
    expect(parseExport(JSON.stringify(data))).toEqual(data)
  })

  it('格式不符時回傳 null', async () => {
    const data = await exported()
    const first = (copy: typeof data) => copy.file.canvases[0]
    const broken = (change: (copy: ReturnType<typeof structuredClone<typeof data>>) => void) => {
      const copy = structuredClone(data)
      change(copy)
      return JSON.stringify(copy)
    }
    expect(parseExport('不是 JSON')).toBeNull()
    expect(parseExport('{}')).toBeNull()
    expect(parseExport(broken((c) => Object.assign(c, { version: 1 })))).toBeNull()
    expect(parseExport(broken((c) => Object.assign(c, { format: 'other' })))).toBeNull()
    expect(parseExport(broken((c) => (c.file.canvases = [])))).toBeNull()
    expect(parseExport(broken((c) => (c.file.canvases[1].id = c.file.canvases[0].id)))).toBeNull()
    expect(parseExport(broken((c) => (c.file.canvases[0].rootId = 'missing')))).toBeNull()
    expect(parseExport(broken((c) => first(c).nodes[first(c).rootId].children.push('missing')))).toBeNull()
    expect(parseExport(broken((c) => Object.assign(first(c).nodes[first(c).rootId], { content: [{ type: 'x' }] })))).toBeNull()
    expect(parseExport(broken((c) => Object.assign(c.assets, { a: 'http://example.com/a.png' })))).toBeNull()
    expect(parseExport(broken((c) => Object.assign(first(c).nodes[first(c).rootId], { note: 'x' })))).toBeNull()
    expect(parseExport(broken((c) => Object.assign(first(c).nodes[first(c).rootId], { note: [{ type: 'x' }] })))).toBeNull()
    // 節點 ID 與 Object.prototype 成員同名
    for (const unsafe of ['__proto__', 'constructor']) {
      expect(parseExport(broken((c) => {
        const root = first(c).nodes[first(c).rootId]
        root.children.push(unsafe)
        Object.defineProperty(first(c).nodes, unsafe, { value: { ...root, id: unsafe, parentId: root.id, children: [] }, enumerable: true })
      }))).toBeNull()
    }
    // 沒有連到根節點的節點
    expect(
      parseExport(
        broken((c) => {
          const root = first(c).nodes[first(c).rootId]
          first(c).nodes.orphan = { ...root, id: 'orphan', parentId: root.id, children: [] }
        }),
      ),
    ).toBeNull()
  })

  it('匯入為新檔案：檔案、畫布、節點與圖片換新 ID，內容與結構不變', async () => {
    const data = await exported()
    let n = 0
    const result = prepareImport(data, () => `new${++n}`, 900)
    const assetIds = Object.fromEntries(result.assets.map((asset, i) => [Object.keys(data.assets)[i], asset.id]))
    expect(result.assets.map((asset) => asset.dataUrl)).toEqual(Object.values(data.assets))
    expect(result.file.id).not.toBe(data.file.id)
    expect(result.file.updatedAt).toBe(900)
    expect(result.file.title).toBe(data.file.title)
    expect(result.file.canvases).toHaveLength(data.file.canvases.length)
    result.file.canvases.forEach((canvas, i) => {
      const original = data.file.canvases[i]
      expect(canvas.id).not.toBe(original.id)
      expect(canvas.title).toBe(original.title)
      expect(canvas.nodes[original.rootId]).toBeUndefined()
      // 依樹狀結構逐一比對：ID 換新，內容中的圖片 ID 換成新的
      const compare = (newId: string, oldId: string) => {
        const node = canvas.nodes[newId]
        const old = original.nodes[oldId]
        expect(node.id).toBe(newId)
        expect(node.content).toEqual(
          old.content.map((segment) => (segment.type === 'image' ? { ...segment, assetId: assetIds[segment.assetId] } : segment)),
        )
        expect(node.children).toHaveLength(old.children.length)
        node.children.forEach((child, j) => {
          expect(canvas.nodes[child].parentId).toBe(newId)
          compare(child, old.children[j])
        })
      }
      compare(canvas.rootId, original.rootId)
    })
  })

  it('匯入時畫布連結改指向新的畫布與節點 ID', async () => {
    const file = sampleFile()
    const [first, second] = file.canvases
    const link = `[第二張](canvas:${second.id}#${second.rootId})`
    const linked = replaceCanvas(file, updateContent(first, first.rootId, [{ type: 'text', text: link }], 100))
    const data = await buildExport(linked, async () => undefined, 500)
    let n = 0
    const result = prepareImport(data, () => `new${++n}`, 900)
    const [newFirst, newSecond] = result.file.canvases
    expect(newFirst.nodes[newFirst.rootId].content).toEqual([
      { type: 'text', text: `[第二張](canvas:${newSecond.id}#${newSecond.rootId})` },
    ])
  })

  it('匯入時捨棄不合法的樣式值', async () => {
    const data = await buildExport(sampleFile(), async () => undefined, 500)
    const first = data.file.canvases[0]
    first.nodes[first.rootId].style = { background: 'url(https://example.com/t)', color: '#e53e3e' }
    const result = prepareImport(data, () => crypto.randomUUID(), 900)
    const canvas = result.file.canvases[0]
    expect(canvas.nodes[canvas.rootId].style).toEqual({ color: '#e53e3e' })
  })

  it('匯入時清理內容與備註的文字樣式標籤', async () => {
    const data = await buildExport(sampleFile(), async () => undefined, 500)
    const first = data.file.canvases[0]
    const root = first.nodes[first.rootId]
    root.content = [{ type: 'text', text: '<span style="color:#e03131;position:fixed">甲</span>' }]
    root.note = [{ type: 'text', text: '<span style="x">乙</span>' }]
    const result = prepareImport(data, () => crypto.randomUUID(), 900)
    const canvas = result.file.canvases[0]
    expect(canvas.nodes[canvas.rootId].content).toEqual([{ type: 'text', text: '<span style="color:#e03131">甲</span>' }])
    expect(canvas.nodes[canvas.rootId].note).toEqual([{ type: 'text', text: '乙' }])
  })

  it('關聯線：匯出後再匯入，兩端改指向新節點，樣式與把手保留', async () => {
    const file = sampleFile()
    const canvas = file.canvases[0]
    const childId = canvas.nodes[canvas.rootId].children[0]
    const { canvas: linked, relationId } = addRelation(canvas, canvas.rootId, childId, 100)
    const styled = updateRelation(linked, relationId!, { label: '依據', targetControl: { x: 5, y: -5 }, labelPosition: 0.3, style: { color: '#e53e3e', lineStyle: 'dotted' } }, 100)
    const data = parseExport(JSON.stringify(await buildExport(replaceCanvas(file, styled), async () => undefined, 500)))!
    expect(data).not.toBeNull()
    const result = prepareImport(data, () => crypto.randomUUID(), 900)
    const imported = result.file.canvases[0]
    const [relation] = Object.values(relationsOf(imported))
    expect(relation.id).not.toBe(relationId)
    expect(relation.sourceId).toBe(imported.rootId)
    expect(relation.targetId).toBe(imported.nodes[imported.rootId].children[0])
    expect(relation).toMatchObject({ label: '依據', targetControl: { x: 5, y: -5 }, labelPosition: 0.3, style: { color: '#e53e3e', lineStyle: 'dotted' } })
  })

  it('關聯線格式不符時整份不匯入；樣式值不合法時只捨棄該值', async () => {
    const file = sampleFile()
    const canvas = file.canvases[0]
    const childId = canvas.nodes[canvas.rootId].children[0]
    const { canvas: linked, relationId } = addRelation(canvas, canvas.rootId, childId, 100)
    const data = await buildExport(replaceCanvas(file, linked), async () => undefined, 500)
    const variant = (change: (relation: Record<string, unknown>) => void) => {
      const copy = structuredClone(data)
      change(copy.file.canvases[0].relations![relationId!] as unknown as Record<string, unknown>)
      return JSON.stringify(copy)
    }
    expect(parseExport(variant((r) => (r.targetId = 'missing')))).toBeNull()
    expect(parseExport(variant((r) => (r.targetId = r.sourceId)))).toBeNull()
    expect(parseExport(variant((r) => (r.id = 'other')))).toBeNull()
    expect(parseExport(variant((r) => delete r.label))).toBeNull()
    expect(parseExport(variant((r) => (r.note = [{ type: 'text' }])))).toBeNull()
    const loose = parseExport(variant((r) => (r.style = { color: 'url(x)', arrow: 'both' })))!
    const [relation] = Object.values(relationsOf(prepareImport(loose, () => crypto.randomUUID(), 900).file.canvases[0]))
    expect(relation.style).toEqual({ arrow: 'both' })
  })

  it('10000 層單線節點鏈也能匯入（#140）', async () => {
    const file = createFile('深層', 100)
    const [canvas] = file.canvases
    let parent = canvas.nodes[canvas.rootId]
    for (let i = 1; i < 10000; i++) {
      const child = { ...parent, id: `n${i}`, parentId: parent.id, children: [] }
      parent.children = [child.id]
      canvas.nodes[child.id] = child
      parent = child
    }
    const data = await buildExport(file, async () => undefined, 500)
    expect(parseExport(JSON.stringify(data))).toEqual(data)
  })

  it('data URL 還原為 Blob', async () => {
    const blob = new Blob([new Uint8Array([0, 1, 255])], { type: 'image/png' })
    const back = dataUrlToBlob(await blobToDataUrl(blob))
    expect(back.type).toBe('image/png')
    expect([...new Uint8Array(await back.arrayBuffer())]).toEqual([0, 1, 255])
  })
})

describe('JSON 備註', () => {
  function withNotes() {
    const file = sampleFile()
    const [first, second] = file.canvases
    const child = first.nodes[first.rootId].children[0]
    let canvas = setNote(first, { kind: 'node', id: child }, [
      { type: 'text', text: `見 [第二張](canvas:${second.id}#${second.rootId})` },
      { type: 'image', assetId: 'n', width: 40, height: 20 },
    ], 100)
    const added = addRelation(canvas, canvas.rootId, child, 100)
    canvas = setNote(added.canvas, { kind: 'relation', id: added.relationId! }, [{ type: 'image', assetId: 'r', width: 40, height: 20 }], 100)
    return { file: replaceCanvas(file, canvas), child }
  }

  it('圖片清單包含節點與關聯線備註中的圖片', () => {
    expect(imageAssetIds(withNotes().file).sort()).toEqual(['a', 'b', 'n', 'r'])
  })

  it('匯出再匯入：備註保留，圖片 ID 與畫布連結改為新檔案的', async () => {
    const { file, child } = withNotes()
    const blobs = Object.fromEntries(['a', 'b', 'n', 'r'].map((id) => [id, new Blob([id], { type: 'image/png' })]))
    const data = parseExport(JSON.stringify(await buildExport(file, async (id) => blobs[id], 500)))!
    let n = 0
    const result = prepareImport(data, () => `new${++n}`, 900)
    const assetOf = (oldId: string) => result.assets[Object.keys(data.assets).indexOf(oldId)].id
    const [newFirst, newSecond] = result.file.canvases
    const newChild = newFirst.nodes[newFirst.rootId].children[0]
    expect(newChild).not.toBe(child)
    expect(newFirst.nodes[newChild].note).toEqual([
      { type: 'text', text: `見 [第二張](canvas:${newSecond.id}#${newSecond.rootId})` },
      { type: 'image', assetId: assetOf('n'), width: 40, height: 20 },
    ])
    expect(Object.values(relationsOf(newFirst))[0].note).toEqual([{ type: 'image', assetId: assetOf('r'), width: 40, height: 20 }])
  })
})

describe('JSON 備註類型', () => {
  it('匯出包含備註類型；匯入時不在類型清單中的類型改為無類型', async () => {
    const file = sampleFile()
    const [first] = file.canvases
    const child = first.nodes[first.rootId].children[0]
    let canvas = setNoteType(setNote(first, { kind: 'node', id: first.rootId }, [{ type: 'text', text: '根' }], 100), { kind: 'node', id: first.rootId }, 'known', 100)
    canvas = setNoteType(setNote(canvas, { kind: 'node', id: child }, [{ type: 'text', text: '子' }], 100), { kind: 'node', id: child }, 'gone', 100)
    const added = addRelation(canvas, canvas.rootId, child, 100)
    const relation = { kind: 'relation', id: added.relationId! } as const
    canvas = setNoteType(setNote(added.canvas, relation, [{ type: 'text', text: '線' }], 100), relation, 'gone', 100)
    const exported = await buildExport(replaceCanvas(file, canvas), async () => new Blob(['x'], { type: 'image/png' }), 500)
    expect(exported.file.canvases[0].nodes[child].noteType).toBe('gone')
    const data = parseExport(JSON.stringify(exported))!
    const imported = prepareImport(data, () => crypto.randomUUID(), 900, new Set(['known'])).file.canvases[0]
    expect(imported.nodes[imported.rootId].noteType).toBe('known')
    expect('noteType' in imported.nodes[imported.nodes[imported.rootId].children[0]]).toBe(false)
    expect('noteType' in Object.values(relationsOf(imported))[0]).toBe(false)
    const none = prepareImport(data, () => crypto.randomUUID(), 900).file.canvases[0]
    expect('noteType' in none.nodes[none.rootId]).toBe(false)
  })
})

describe('JSON 備註展開狀態', () => {
  it('匯出包含展開狀態；匯入時只保留合法值，沒有備註時移除', async () => {
    const file = sampleFile()
    const [first] = file.canvases
    const child = first.nodes[first.rootId].children[0]
    let canvas = setNote(first, { kind: 'node', id: first.rootId }, [{ type: 'text', text: '根' }], 100)
    canvas = setNote(canvas, { kind: 'node', id: child }, [{ type: 'text', text: '子' }], 100)
    canvas = {
      ...canvas,
      nodes: {
        ...canvas.nodes,
        [canvas.rootId]: { ...canvas.nodes[canvas.rootId], noteDisplay: 'shown' },
        [child]: { ...canvas.nodes[child], noteDisplay: 'open' as never },
      },
    }
    const exported = await buildExport(replaceCanvas(file, canvas), async () => new Blob(['x'], { type: 'image/png' }), 500)
    expect(exported.file.canvases[0].nodes[canvas.rootId].noteDisplay).toBe('shown')
    const imported = prepareImport(parseExport(JSON.stringify(exported))!, () => crypto.randomUUID(), 900).file.canvases[0]
    expect(imported.nodes[imported.rootId].noteDisplay).toBe('shown')
    expect('noteDisplay' in imported.nodes[imported.nodes[imported.rootId].children[0]]).toBe(false)
  })
})

describe('JSON 備註樣式', () => {
  it('匯出包含備註樣式；匯入時只保留合法欄位', async () => {
    const file = sampleFile()
    const [first] = file.canvases
    const child = first.nodes[first.rootId].children[0]
    let canvas = setNote(first, { kind: 'node', id: first.rootId }, [{ type: 'text', text: '根' }], 100)
    canvas = setNote(canvas, { kind: 'node', id: child }, [{ type: 'text', text: '子' }], 100)
    canvas = {
      ...canvas,
      nodes: {
        ...canvas.nodes,
        [canvas.rootId]: { ...canvas.nodes[canvas.rootId], noteStyle: { background: '#ffffff', shape: 'star' as never } },
        [child]: { ...canvas.nodes[child], noteStyle: { fontSize: 13 } as never },
      },
    }
    const exported = await buildExport(replaceCanvas(file, canvas), async () => new Blob(['x'], { type: 'image/png' }), 500)
    const imported = prepareImport(parseExport(JSON.stringify(exported))!, () => crypto.randomUUID(), 900).file.canvases[0]
    expect(imported.nodes[imported.rootId].noteStyle).toEqual({ background: '#ffffff' })
    expect('noteStyle' in imported.nodes[imported.nodes[imported.rootId].children[0]]).toBe(false)
  })
})

describe('JSON 標籤', () => {
  const tagged = () => {
    const file = sampleFile()
    const canvas = file.canvases[0]
    const nodes = { ...canvas.nodes, [canvas.rootId]: { ...canvas.nodes[canvas.rootId], tags: ['t1'] } }
    return {
      ...replaceCanvas(file, { ...canvas, nodes }),
      tags: { t1: { id: 't1', name: '待辦', color: '#e53e3e', updatedAt: 100 } },
    }
  }

  it('匯出再匯入保留標籤清單與節點標籤', async () => {
    const data = await buildExport(tagged(), async () => undefined, 500)
    const parsed = parseExport(JSON.stringify(data))!
    expect(parsed.file.tags).toEqual(tagged().tags)
    let n = 0
    const imported = prepareImport(parsed, () => `id${n++}`, 600).file
    expect(imported.tags).toEqual(tagged().tags)
    expect(imported.canvases[0].nodes[imported.canvases[0].rootId].tags).toEqual(['t1'])
  })

  it('標籤 ID 是程式保留名稱、名稱不合法或節點標籤不是字串時視為格式不正確', async () => {
    const data = await buildExport(tagged(), async () => undefined, 500)
    const json = JSON.stringify(data)
    expect(parseExport(json.replace('"t1":{"id":"t1"', '"__proto__":{"id":"__proto__"'))).toBeNull()
    expect(parseExport(json.replace('"name":"待辦"', '"name":"有 空白"'))).toBeNull()
    expect(parseExport(json.replace('"tags":["t1"]', '"tags":[1]'))).toBeNull()
    expect(parseExport(json.replace('"tags":["t1"]', '"tags":["constructor"]'))).toBeNull()
  })

  it('匯入時不正確的標籤顏色改回預設', async () => {
    const data = await buildExport(tagged(), async () => undefined, 500)
    const parsed = parseExport(JSON.stringify(data).replace('"color":"#e53e3e"', '"color":"abc"'))!
    expect(prepareImport(parsed, () => 'x', 600).file.tags?.t1.color).toBe(DEFAULT_TAG_COLOR)
  })
})

describe('JSON 標籤類型', () => {
  const typed = (): MindFile => ({
    ...sampleFile(),
    tagTypes: {
      general: GENERAL_TAG_TYPE,
      x: { id: 'x', name: '狀態', style: { ...GENERAL_TAG_STYLE, placement: 'outside-right' }, updatedAt: 100 },
    },
    defaultTagType: { id: 'x', updatedAt: 100 },
    tags: { t1: { id: 't1', name: '待辦', color: '#e53e3e', typeId: 'x', updatedAt: 100 } },
  })

  it('匯出再匯入保留類型清單、預設類型與標籤的類型', async () => {
    const data = await buildExport(typed(), async () => undefined, 500)
    const imported = prepareImport(parseExport(JSON.stringify(data))!, () => crypto.randomUUID(), 600).file
    expect(imported.tagTypes).toEqual(typed().tagTypes)
    expect(imported.defaultTagType).toEqual(typed().defaultTagType)
    expect(imported.tags!.t1.typeId).toBe('x')
  })

  it('類型名稱空白或 ID 是保留名稱時格式不正確；不合法的樣式改回「一般」，不存在的類型改用預設', async () => {
    const json = JSON.stringify(await buildExport(typed(), async () => undefined, 500))
    expect(parseExport(json.replace('"name":"狀態"', '"name":" "'))).toBeNull()
    expect(parseExport(json.replace('"x":{"id":"x"', '"__proto__":{"id":"__proto__"'))).toBeNull()
    const fixed = prepareImport(parseExport(json.replace('"placement":"outside-right"', '"placement":"nowhere"').replace('"typeId":"x"', '"typeId":"gone"'))!, () => 'y', 600).file
    expect(fixed.tagTypes!.x.style.placement).toBe(GENERAL_TAG_STYLE.placement)
    expect(fixed.tags!.t1.typeId).toBeUndefined()
  })
})

describe('JSON 節點寬度', () => {
  it('匯出入保留固定寬度；不合法的寬度移除', async () => {
    const file = sampleFile()
    const [first] = file.canvases
    const child = first.nodes[first.rootId].children[0]
    const widened = replaceCanvas(file, setNodeWidth(first, [first.rootId], 160, 100))
    const exported = await buildExport(widened, async () => new Blob(['x'], { type: 'image/png' }), 500)
    exported.file.canvases[0].nodes[child] = { ...exported.file.canvases[0].nodes[child], width: 'wide' as unknown as number }
    const data = parseExport(JSON.stringify(exported))!
    const imported = prepareImport(data, () => crypto.randomUUID(), 900).file.canvases[0]
    expect(imported.nodes[imported.rootId].width).toBe(160)
    expect('width' in imported.nodes[imported.nodes[imported.rootId].children[0]]).toBe(false)
  })
})
