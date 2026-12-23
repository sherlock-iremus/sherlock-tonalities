import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildModelUsage,
  buildTopConcepts,
  getConceptSource,
  getContributionMetrics,
  getHierarchySlices,
  getNamespaceLabel,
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
