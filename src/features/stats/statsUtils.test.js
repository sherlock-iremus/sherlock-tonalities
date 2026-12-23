import assert from 'node:assert/strict'
import test from 'node:test'
import {
  STATS_CSV_HEADERS,
  buildModelUsage,
  buildStatsCsv,
  buildTopConcepts,
  getConceptSource,
  getContributionMetrics,
  getHierarchySlices,
  getNamespaceLabel,
  getStatsCsvFilename,
} from './statsUtils.js'

const models = [
  {
    baseIri: 'https://w3id.org/polifonia/ontology/modal-tonal/Cadences_FilaberGuillotelGurrieri_2023#',
    name: 'Cadences (Renaissance)',
  },
  {
    baseIri: 'https://w3id.org/polifonia/ontology/modal-tonal/Mangani-Sabaino_TextMusic/',
    name: 'Text-Music Relations',
  },
  {
    baseIri: 'https://w3id.org/polifonia/ontology/music-analysis/zarlino/',
    name: 'Zarlino',
  },
]

const cadenceIri =
  'https://w3id.org/polifonia/ontology/modal-tonal/Cadences_FilaberGuillotelGurrieri_2023#PerfectCadence'
const relationIri =
  'https://w3id.org/polifonia/ontology/modal-tonal/Mangani-Sabaino_TextMusic/SyllabicRelation'
const zarlinoIri = 'https://w3id.org/polifonia/ontology/music-analysis/zarlino/Mode'

test('attributes concepts to their theoretical model', () => {
  assert.deepEqual(
    {
      name: getConceptSource(cadenceIri, models).name,
      known: getConceptSource(cadenceIri, models).known,
    },
    { name: 'Cadences (Renaissance)', known: true }
  )
  assert.equal(getConceptSource(relationIri, models).name, 'Text-Music Relations')
})

test('uses the longest matching model namespace and avoids partial prefix matches', () => {
  const nestedModels = [
    { baseIri: 'https://example.org/Fugue', name: 'Fugue' },
    { baseIri: 'https://example.org/Fugue/Baroque/', name: 'Baroque Fugue' },
  ]
  assert.equal(getConceptSource('https://example.org/Fugue/Baroque/Subject', nestedModels).name, 'Baroque Fugue')
  assert.equal(getConceptSource('https://example.org/Fugue/Subject', nestedModels).name, 'Fugue')
  assert.equal(getConceptSource('https://example.org/FugueExtra/Subject', nestedModels).known, false)
})

test('keeps model context for unknown concepts by falling back to the namespace', () => {
  assert.equal(getNamespaceLabel('https://example.org/otherOntology#Concept'), 'otherOntology')
  assert.equal(getNamespaceLabel('https://example.org/otherOntology/Concept'), 'otherOntology')
  const source = getConceptSource('https://example.org/otherOntology#Concept', models)
  assert.equal(source.name, 'otherOntology')
  assert.equal(source.known, false)
})

test('groups usage counts and distinct concepts by theoretical model', () => {
  const usage = buildModelUsage(
    [
      { conceptIRI: cadenceIri, count: 6 },
      { conceptIRI: relationIri, count: 4 },
      { conceptIRI: zarlinoIri, count: 2 },
      {
        conceptIRI:
          'https://w3id.org/polifonia/ontology/modal-tonal/Cadences_FilaberGuillotelGurrieri_2023#Suspension',
        count: 3,
      },
      { conceptIRI: 'https://example.org/otherOntology#Concept', count: 1 },
    ],
    models
  )

  assert.deepEqual(
    usage.map(({ label, value, conceptCount }) => ({ label, value, conceptCount })),
    [
      { label: 'Cadences (Renaissance)', value: 9, conceptCount: 2 },
      { label: 'Text-Music Relations', value: 4, conceptCount: 1 },
      { label: 'Zarlino', value: 2, conceptCount: 1 },
      { label: 'otherOntology', value: 1, conceptCount: 1 },
    ]
  )
})

test('top concepts keep both the concept label and its model name', () => {
  const top = buildTopConcepts(
    [
      { conceptIRI: cadenceIri, count: 6 },
      { conceptIRI: relationIri, count: 4 },
      { conceptIRI: zarlinoIri, count: 2 },
    ],
    models,
    2
  )

  assert.deepEqual(
    top.map(({ label, modelName, uses }) => ({ label, modelName, uses })),
    [
      { label: 'PerfectCadence', modelName: 'Cadences (Renaissance)', uses: 6 },
      { label: 'SyllabicRelation', modelName: 'Text-Music Relations', uses: 4 },
    ]
  )
})

test('builds contribution and hierarchy metrics with zero-safe defaults', () => {
  assert.deepEqual(
    getContributionMetrics({ annotations: 5, comments: 3, concepts: 12 }).map(({ key, value }) => ({ key, value })),
    [
      { key: 'comments', value: 3 },
      { key: 'selections', value: 5 },
      { key: 'concepts', value: 12 },
    ]
  )
  assert.deepEqual(
    getHierarchySlices({ rootAnnotationsCount: 7, subAnnotationsCount: 2 }).map(({ id, value }) => ({ id, value })),
    [
      { id: 'root', value: 7 },
      { id: 'nested', value: 2 },
    ]
  )
  assert.equal(getContributionMetrics()[0].value, 0)
  assert.equal(getHierarchySlices().reduce((total, slice) => total + slice.value, 0), 0)
})

const parseCsv = value => {
  const rows = []
  let row = []
  let cell = ''
  let quoted = false

  for (let index = 0; index < value.length; index += 1) {
    const character = value[index]
    if (quoted) {
      if (character === '"' && value[index + 1] === '"') {
        cell += '"'
        index += 1
      } else if (character === '"') quoted = false
      else cell += character
    } else if (character === '"') quoted = true
    else if (character === ',') {
      row.push(cell)
      cell = ''
    } else if (character === '\r' && value[index + 1] === '\n') {
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
      index += 1
    } else cell += character
  }

  row.push(cell)
  rows.push(row)
  return rows
}

test('exports every stats section as clean, consistently shaped CSV rows', () => {
  const conceptRows = Array.from({ length: 10 }, (_, index) => ({
    conceptIRI: `${cadenceIri}${index}`,
    count: 10 - index,
  }))
  const contributorActivity = [
    { contributor: 'https://example.org/people/jane', selections: 2, comments: 3, concepts: 4, total: 9 },
    { contributor: 'https://example.org/people/abcdef123', selections: 1, comments: 0, concepts: 0, total: 1 },
  ]
  const csv = buildStatsCsv({
    metrics: getContributionMetrics({ annotations: 2, comments: 3, concepts: 4 }),
    contributorStats: contributorActivity,
    contributorNames: new Map([['https://example.org/people/jane', 'Jane "JJ", Doe\nResearcher']]),
    modelUsage: buildModelUsage(conceptRows, models),
    conceptUsage: conceptRows,
    models,
    hierarchySlices: getHierarchySlices({ rootAnnotationsCount: 2, subAnnotationsCount: 1 }),
    entityStats: [
      {
        entity: 'https://example.org/selections/12345678-abcd',
        concepts: 4,
        comments: 3,
        total: 7,
      },
    ],
  })
  const [headers, ...rows] = parseCsv(csv)

  assert.deepEqual(headers, STATS_CSV_HEADERS)
  assert.ok(rows.every(row => row.length === headers.length))

  const summaryRows = rows.filter(([section]) => section === 'Contribution summary')
  assert.deepEqual(
    summaryRows.map(([, item, , , , value]) => [item, value]),
    [
      ['Comments', '3'],
      ['Selections', '2'],
      ['Concept tags', '4'],
    ]
  )

  const contributorRows = rows.filter(([section]) => section === 'Activity by contributor')
  assert.equal(contributorRows[0][1], 'Jane "JJ", Doe\nResearcher')
  assert.deepEqual(
    contributorRows.slice(0, 4).map(([, , , , metric, value]) => [metric, value]),
    [
      ['Selections', '2'],
      ['Comments', '3'],
      ['Concept tags', '4'],
      ['Total contributions', '9'],
    ]
  )
  assert.equal(contributorRows[4][1], 'Contributor abcdef')
  assert.equal(contributorRows[4][3], 'https://example.org/people/abcdef123')

  const modelRows = rows.filter(([section]) => section === 'Concepts by theoretical model')
  assert.deepEqual(
    modelRows.map(([, item, , , metric, value, share]) => [item, metric, value, share]),
    [
      ['Total concept uses', 'Concept uses', '55', ''],
      ['Cadences (Renaissance)', 'Concept uses', '55', '100'],
      ['Cadences (Renaissance)', 'Distinct concepts', '10', ''],
    ]
  )

  const conceptExportRows = rows.filter(([section, , , , metric]) => section === 'Concept usage' && metric === 'Uses')
  assert.equal(conceptExportRows.length, 10)
  assert.deepEqual(
    conceptExportRows.map(([, , , , , value]) => value),
    ['10', '9', '8', '7', '6', '5', '4', '3', '2', '1']
  )

  const hierarchyRows = rows.filter(
    ([section, item]) => section === 'Selection structure' && item !== 'Total selections'
  )
  assert.deepEqual(
    hierarchyRows.map(([, item, , , , value, share]) => [item, value, share]),
    [
      ['Top-level selections', '2', '67'],
      ['Nested sub-selections', '1', '33'],
    ]
  )

  const selectionRows = rows.filter(([section]) => section === 'Most annotated selections')
  assert.deepEqual(
    selectionRows.map(([, item, , identifier, metric, value]) => [item, identifier, metric, value]),
    [
      ['Selection 12345678', 'https://example.org/selections/12345678-abcd', 'Concept tags', '4'],
      ['Selection 12345678', 'https://example.org/selections/12345678-abcd', 'Comments', '3'],
      ['Selection 12345678', 'https://example.org/selections/12345678-abcd', 'Total contributions', '7'],
    ]
  )
})

test('creates a safe, dated CSV filename from the score title', () => {
  assert.equal(
    getStatsCsvFilename('Étude, Op. 12 / No. 3', new Date(2026, 11, 23)),
    'etude-op-12-no-3-statistics-2026-12-23.csv'
  )
  assert.equal(getStatsCsvFilename('', new Date(2026, 0, 2)), 'project-statistics-2026-01-02.csv')
})
