export const CONTRIBUTION_COLORS = {
  selections: '#6366F1',
  comments: '#F59E0B',
  concepts: '#0EA5E9',
}

export const CONTRIBUTION_LEGEND = [
  { key: 'selections', label: 'Selections', color: CONTRIBUTION_COLORS.selections },
  { key: 'comments', label: 'Comments', color: CONTRIBUTION_COLORS.comments },
  { key: 'concepts', label: 'Concept tags', color: CONTRIBUTION_COLORS.concepts },
]

export const HIERARCHY_COLORS = {
  root: '#6366F1',
  nested: '#A78BFA',
}

export const MODEL_COLORS = [
  '#7C3AED',
  '#0EA5E9',
  '#F97316',
  '#10B981',
  '#EC4899',
  '#EAB308',
  '#4F46E5',
  '#EF4444',
  '#14B8A6',
  '#8B5CF6',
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
    key: 'selections',
    label: 'Selections',
    description: 'Top-level and nested selections',
    value: Number(projectStats.annotations) || 0,
    color: CONTRIBUTION_COLORS.selections,
  },
  {
    key: 'comments',
    label: 'Comments',
    description: 'Free-text notes on selections',
    value: Number(projectStats.comments) || 0,
    color: CONTRIBUTION_COLORS.comments,
  },
  {
    key: 'concepts',
    label: 'Concept tags',
    description: 'Concepts assigned from theoretical models',
    value: Number(projectStats.concepts) || 0,
    color: CONTRIBUTION_COLORS.concepts,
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
