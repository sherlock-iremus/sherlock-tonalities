export const CONTRIBUTION_COLORS = {
  selections: '#3f51b5',
  comments: '#ff9800',
  concepts: '#2196f3',
}

export const CONTRIBUTION_LEGEND = [
  { key: 'selections', label: 'Selections', color: CONTRIBUTION_COLORS.selections },
  { key: 'comments', label: 'Comments', color: CONTRIBUTION_COLORS.comments },
  { key: 'concepts', label: 'Concept tags', color: CONTRIBUTION_COLORS.concepts },
]

export const HIERARCHY_COLORS = {
  root: '#3f51b5',
  nested: '#9fa8da',
}

export const MODEL_COLORS = [
  '#2196f3',
  '#9c27b0',
  '#ff5722',
  '#4caf50',
  '#e91e63',
  '#ffc107',
  '#3f51b5',
  '#f44336',
  '#009688',
  '#673ab7',
]

export const TOP_CONCEPTS_LIMIT = 8

const countFormatter = new Intl.NumberFormat()

export const formatCount = value => countFormatter.format(Number.isFinite(Number(value)) ? Number(value) : 0)

export const formatPercent = (value, total) => (total > 0 ? Math.round((Number(value) / Number(total)) * 100) : 0)

const normalizeModelPrefix = prefix => (prefix || '').trim().replace(/[#/]+$/, '').toLowerCase()

const getLocalName = iri => (iri ? (iri.includes('#') ? iri.split('#').pop() : iri.split('/').pop()) : '')

const hashString = value => {
  let hash = 0
  for (let index = 0; index < value.length; index += 1) hash = (hash << 5) - hash + value.charCodeAt(index)
  return Math.abs(hash)
}

export const getModelColor = index =>
  MODEL_COLORS[((Number(index) || 0) % MODEL_COLORS.length + MODEL_COLORS.length) % MODEL_COLORS.length]

export const getNamespaceLabel = iri => {
  if (!iri) return 'Unclassified'
  const withoutQuery = iri.split('?')[0]
  const hashIndex = withoutQuery.indexOf('#')
  const namespace =
    hashIndex !== -1
      ? withoutQuery.slice(0, hashIndex)
      : withoutQuery.includes('/')
      ? withoutQuery.slice(0, withoutQuery.lastIndexOf('/'))
      : withoutQuery
  const label = namespace.replace(/[#/]+$/, '').split('/').filter(Boolean).pop()
  return label || 'Unclassified'
}

/**
 * Attach a concept to the theoretical model whose base IRI is its longest prefix.
 * Falls back to the concept namespace so model context is never lost when the
 * external model catalogue is unavailable or a concept comes from another source.
 */
export const getConceptSource = (conceptIri, models = []) => {
  if (!conceptIri) return { key: 'unclassified', name: 'Unclassified', color: '#94A3B8', known: false }

  const lowerIri = conceptIri.toLowerCase()
  let match = null

  models.forEach((model, index) => {
    const baseIri = model?.baseIri
    if (!baseIri) return
    const normalizedBase = normalizeModelPrefix(baseIri)
    if (!normalizedBase) return
    const isWithinModel =
      lowerIri === normalizedBase ||
      lowerIri.startsWith(`${normalizedBase}/`) ||
      lowerIri.startsWith(`${normalizedBase}#`)
    if (isWithinModel && (!match || normalizedBase.length > match.normalizedBase.length))
      match = { model, index, normalizedBase }
  })

  if (match)
    return {
      key: match.model.baseIri,
      name: match.model.name || getNamespaceLabel(conceptIri),
      color: getModelColor(match.index),
      known: true,
    }

  const namespace = getNamespaceLabel(conceptIri)
  return {
    key: `namespace:${namespace.toLowerCase()}`,
    name: namespace,
    color: MODEL_COLORS[hashString(namespace) % MODEL_COLORS.length],
    known: false,
  }
}

export const buildModelUsage = (conceptUsage = [], models = []) => {
  const groups = new Map()

  conceptUsage.forEach(({ conceptIRI, count } = {}) => {
    const value = Number(count)
    if (!conceptIRI || !Number.isFinite(value) || value <= 0) return
    const source = getConceptSource(conceptIRI, models)
    const current = groups.get(source.key) || {
      id: source.key,
      label: source.name,
      color: source.color,
      value: 0,
      conceptCount: 0,
      known: source.known,
    }
    current.value += value
    current.conceptCount += 1
    groups.set(source.key, current)
  })

  return [...groups.values()].sort((a, b) => b.value - a.value || a.label.localeCompare(b.label))
}

export const buildTopConcepts = (conceptUsage = [], models = [], limit = TOP_CONCEPTS_LIMIT) =>
  conceptUsage
    .filter(({ conceptIRI, count } = {}) => conceptIRI && Number(count) > 0)
    .map(({ conceptIRI, count }) => {
      const source = getConceptSource(conceptIRI, models)
      return {
        id: conceptIRI,
        iri: conceptIRI,
        label: getLocalName(conceptIRI) || 'Concept',
        modelName: source.name,
        color: source.color,
        uses: Number(count),
      }
    })
    .sort((a, b) => b.uses - a.uses || a.label.localeCompare(b.label) || a.iri.localeCompare(b.iri))
    .slice(0, Math.max(0, limit))

export const getContributionMetrics = (projectStats = {}) => [
  {
    key: 'comments',
    label: 'Comments',
    value: Number(projectStats.comments) || 0,
  },
  {
    key: 'selections',
    label: 'Selections',
    value: Number(projectStats.annotations) || 0,
  },
  {
    key: 'concepts',
    label: 'Concept tags',
    value: Number(projectStats.concepts) || 0,
  },
]

export const getHierarchySlices = (annotationCounts = {}) => {
  const root = Number(annotationCounts.rootAnnotationsCount) || 0
  const nested = Number(annotationCounts.subAnnotationsCount) || 0
  return [
    {
      id: 'root',
      label: 'Top-level selections',
      description: 'Selections attached directly to score items',
      value: root,
      color: HIERARCHY_COLORS.root,
    },
    {
      id: 'nested',
      label: 'Nested sub-selections',
      description: 'Selections linked inside another selection',
      value: nested,
      color: HIERARCHY_COLORS.nested,
    },
  ]
}

export const getContributorLabel = (contributor, contributorIri = '') =>
  contributor?.name || `Contributor ${String(contributorIri || '').split('/').pop().slice(0, 6)}`

export const STATS_CSV_HEADERS = ['Section', 'Item', 'Detail', 'Identifier', 'Metric', 'Value', 'Share (%)']

const toCsvNumber = value => {
  const number = Number(value)
  return Number.isFinite(number) ? number : 0
}

const escapeCsvCell = value => {
  if (value === null || value === undefined) return ''
  const cell = String(value)
  return /[",\r\n]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell
}

/**
 * Build a rectangular, spreadsheet-friendly export of every statistic shown
 * in the project stats modal. Each row contains one metric so numeric values
 * remain numbers when the CSV is opened in a spreadsheet application.
 */
export const buildStatsCsv = ({
  metrics = [],
  contributorStats = [],
  contributorNames = new Map(),
  modelUsage = [],
  conceptUsage = [],
  models = [],
  hierarchySlices = [],
  entityStats = [],
} = {}) => {
  const rows = []
  const addRow = (section, item, detail, identifier, metric, value, share = '') => {
    rows.push([section, item, detail, identifier, metric, toCsvNumber(value), share])
  }

  metrics.forEach(metric => {
    addRow('Contribution summary', metric.label, '', '', 'Count', metric.value)
  })

  contributorStats.forEach(row => {
    const name = contributorNames.get(row.contributor) || getContributorLabel(null, row.contributor)
    addRow('Activity by contributor', name, '', row.contributor, 'Selections', row.selections)
    addRow('Activity by contributor', name, '', row.contributor, 'Comments', row.comments)
    addRow('Activity by contributor', name, '', row.contributor, 'Concept tags', row.concepts)
    addRow('Activity by contributor', name, '', row.contributor, 'Total contributions', row.total)
  })

  if (modelUsage.length) {
    const totalUses = modelUsage.reduce((total, model) => total + toCsvNumber(model.value), 0)
    addRow('Concepts by theoretical model', 'Total concept uses', '', '', 'Concept uses', totalUses)
    modelUsage.forEach(model => {
      addRow(
        'Concepts by theoretical model',
        model.label,
        '',
        model.id || '',
        'Concept uses',
        model.value,
        formatPercent(model.value, totalUses)
      )
      addRow('Concepts by theoretical model', model.label, '', model.id || '', 'Distinct concepts', model.conceptCount)
    })
  }

  const normalizedConceptUsage = conceptUsage || []
  const concepts = buildTopConcepts(normalizedConceptUsage, models || [], normalizedConceptUsage.length)
  if (concepts.length) {
    addRow('Concept usage', 'Distinct concepts', '', '', 'Concepts', concepts.length)
    concepts.forEach(concept => {
      addRow('Concept usage', concept.label, concept.modelName, concept.iri, 'Uses', concept.uses)
    })
  }

  if (hierarchySlices.length) {
    const totalSelections = hierarchySlices.reduce((total, slice) => total + toCsvNumber(slice.value), 0)
    addRow('Selection structure', 'Total selections', '', '', 'Selections', totalSelections)
    hierarchySlices.forEach(slice => {
      addRow(
        'Selection structure',
        slice.label,
        slice.description || '',
        slice.id || '',
        'Selections',
        slice.value,
        formatPercent(slice.value, totalSelections)
      )
    })
  }

  entityStats.forEach(selection => {
    const shortId = String(selection.entity || '').split('/').pop().slice(0, 8)
    const label = `Selection ${shortId}`
    addRow('Most annotated selections', label, '', selection.entity, 'Concept tags', selection.concepts)
    addRow('Most annotated selections', label, '', selection.entity, 'Comments', selection.comments)
    addRow('Most annotated selections', label, '', selection.entity, 'Total contributions', selection.total)
  })

  return [STATS_CSV_HEADERS, ...rows]
    .map(row => row.map(escapeCsvCell).join(','))
    .join('\r\n')
}

export const getStatsCsvFilename = (scoreTitle, date = new Date()) => {
  const title = String(scoreTitle || 'project')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
  const dateStamp = [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-')
  return `${title || 'project'}-statistics-${dateStamp}.csv`
}
