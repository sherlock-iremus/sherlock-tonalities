import {
  BookmarkBorder,
  ChatBubbleOutline,
  Insights,
  LabelOutlined,
} from '@mui/icons-material'
import {
  Alert,
  Avatar,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  LinearProgress,
  Stack,
  Tooltip,
  Typography,
  useMediaQuery,
} from '@mui/material'
import { alpha, useTheme } from '@mui/material/styles'
import { BarChart } from '@mui/x-charts/BarChart'
import { PieChart } from '@mui/x-charts/PieChart'
import { useMemo } from 'react'
import { useGetModelsQuery } from '../../services/models'
import {
  useGetAnnotationCountsQuery,
  useGetConceptUsageStatsQuery,
  useGetContributorQuery,
  useGetContributorStatsQuery,
  useGetEntityUsageStatsQuery,
  useGetProjectStatsQuery,
} from '../../services/sparql'
import { getUuid, removeBaseIri } from '../../utils'
import {
  CONTRIBUTION_COLORS,
  CONTRIBUTION_LEGEND,
  TOP_CONCEPTS_LIMIT,
  buildModelUsage,
  buildTopConcepts,
  formatCount,
  formatPercent,
  getContributionMetrics,
  getHierarchySlices,
} from './statsUtils'

const METRIC_ICONS = {
  selections: BookmarkBorder,
  comments: ChatBubbleOutline,
  concepts: LabelOutlined,
}

const cardSx = {
  p: { xs: 1.75, sm: 2.25 },
  borderRadius: 3,
  border: '1px solid',
  borderColor: 'divider',
  bgcolor: 'background.paper',
  boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
}

const SectionHeading = ({ title, description }) => (
  <Box sx={{ mb: 1.5 }}>
    <Typography
      variant="h6"
      component="h6"
      sx={{ fontWeight: 700, fontSize: '1.05rem', lineHeight: 1.3, color: 'text.primary' }}
    >
      {title}
    </Typography>
    {description && (
      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.35 }}>
        {description}
      </Typography>
    )}
  </Box>
)

const EmptyChart = ({ message, minHeight = 170 }) => (
  <Stack alignItems="center" justifyContent="center" sx={{ minHeight, px: 2, py: 2 }}>
    <Typography variant="body2" color="text.secondary" textAlign="center" sx={{ maxWidth: 320 }}>
      {message}
    </Typography>
  </Stack>
)

const DonutChart = ({ data, total, centerLabel, valueFormatter, size = 184 }) => {
  const visibleData = data.filter(item => Number(item.value) > 0)

  return (
    <Box sx={{ position: 'relative', width: size, height: size, mx: 'auto', flexShrink: 0 }}>
      <PieChart
        hideLegend
        width={size}
        height={size}
        margin={{ top: 0, bottom: 0, left: 0, right: 0 }}
        series={[
          {
            data: visibleData.map(({ id, label, value, color }) => ({ id, label, value, color })),
            innerRadius: '64%',
            outerRadius: '92%',
            paddingAngle: visibleData.length > 1 ? 2 : 0,
            cornerRadius: 5,
            valueFormatter: valueFormatter || (value => formatCount(value)),
          },
        ]}
        slotProps={{ tooltip: { trigger: 'item' } }}
      />
      <Box
        sx={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          pointerEvents: 'none',
        }}
      >
        <Typography component="div" sx={{ fontWeight: 700, fontSize: 24, lineHeight: 1.1, color: 'text.primary' }}>
          {formatCount(total)}
        </Typography>
        <Typography variant="caption" color="text.secondary">
          {centerLabel}
        </Typography>
      </Box>
    </Box>
  )
}

const LegendDots = ({ items }) => (
  <Stack direction="row" spacing={1.5} flexWrap="wrap" useFlexGap>
    {items.map(item => (
      <Stack key={item.key || item.label} direction="row" spacing={0.65} alignItems="center">
        <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: item.color, flexShrink: 0 }} />
        <Typography variant="caption" color="text.secondary" fontWeight={500}>
          {item.label}
          {item.value !== undefined ? ` ${formatCount(item.value)}` : ''}
        </Typography>
      </Stack>
    ))}
  </Stack>
)

const MetricCard = ({ metric }) => {
  const Icon = METRIC_ICONS[metric.key]

  return (
    <Box
      sx={{
        p: 2,
        minHeight: 108,
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        gap: 1.5,
        borderRadius: 2.5,
        border: '1px solid',
        borderColor: 'divider',
        bgcolor: alpha(metric.color, 0.055),
      }}
    >
      <Box sx={{ minWidth: 0 }}>
        <Typography
          variant="overline"
          sx={{ color: 'text.secondary', fontWeight: 700, letterSpacing: '.06em', lineHeight: 1.3 }}
        >
          {metric.label}
        </Typography>
        <Typography
          component="p"
          sx={{
            mt: 0.25,
            fontSize: { xs: '1.65rem', sm: '1.9rem' },
            fontWeight: 800,
            lineHeight: 1.1,
            color: 'text.primary',
          }}
        >
          {formatCount(metric.value)}
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, fontSize: 12.5 }}>
          {metric.description}
        </Typography>
      </Box>
      <Avatar
        variant="rounded"
        sx={{ width: 38, height: 38, borderRadius: 2, bgcolor: alpha(metric.color, 0.14), color: metric.color }}
      >
        <Icon sx={{ fontSize: 20 }} />
      </Avatar>
    </Box>
  )
}

const ModelUsageLegend = ({ items, total }) => (
  <Stack
    spacing={1.1}
    sx={{
      minWidth: 0,
      maxHeight: { xs: 'none', sm: 252 },
      overflowY: { xs: 'visible', sm: 'auto' },
      pr: { sm: 0.5 },
    }}
  >
    {items.map(item => (
      <Stack key={item.id} direction="row" spacing={1} alignItems="center">
        <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: item.color, flexShrink: 0 }} />
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="body2" fontWeight={600} noWrap title={item.label}>
            {item.label}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {formatCount(item.conceptCount)} {item.conceptCount === 1 ? 'concept' : 'concepts'}
          </Typography>
        </Box>
        <Box sx={{ textAlign: 'right', flexShrink: 0 }}>
          <Typography variant="body2" fontWeight={700} lineHeight={1.2}>
            {formatCount(item.value)}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {formatPercent(item.value, total)}%
          </Typography>
        </Box>
      </Stack>
    ))}
  </Stack>
)

const HierarchyLegend = ({ items, total }) => (
  <Stack spacing={1.6} sx={{ flex: 1, minWidth: 0 }}>
    {items.map(item => (
      <Stack key={item.id} direction="row" spacing={1.25} alignItems="flex-start">
        <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: item.color, flexShrink: 0, mt: 0.65 }} />
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="body2" fontWeight={600}>
            {item.label}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {item.description}
          </Typography>
        </Box>
        <Box sx={{ textAlign: 'right', flexShrink: 0 }}>
          <Typography variant="body2" fontWeight={700} lineHeight={1.2}>
            {formatCount(item.value)}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {formatPercent(item.value, total)}%
          </Typography>
        </Box>
      </Stack>
    ))}
  </Stack>
)

const ContributorActivityRow = ({ row, maxTotal }) => {
  const theme = useTheme()
  const { data: contributor } = useGetContributorQuery(row.contributor, { skip: !row.contributor })
  const fallbackId = getUuid(row.contributor || '').slice(0, 6)
  const name = contributor?.name || `Contributor ${fallbackId}`
  const avatarColor =
    contributor?.color && contributor.color.length > 1 ? contributor.color : theme.palette.grey[500]
  const segments = [
    { key: 'selections', label: 'Selections', value: row.selections, color: CONTRIBUTION_COLORS.selections },
    { key: 'comments', label: 'Comments', value: row.comments, color: CONTRIBUTION_COLORS.comments },
    { key: 'concepts', label: 'Concept tags', value: row.concepts, color: CONTRIBUTION_COLORS.concepts },
  ]

  return (
    <Box>
      <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 0.8 }}>
        <Avatar sx={{ width: 28, height: 28, fontSize: 14, bgcolor: avatarColor, color: '#fff' }}>
          {contributor?.emoji || name.charAt(0).toUpperCase()}
        </Avatar>
        <Typography variant="body2" fontWeight={600} noWrap sx={{ flex: 1, minWidth: 0 }}>
          {name}
        </Typography>
        <Typography variant="body2" fontWeight={700}>
          {formatCount(row.total)}
        </Typography>
      </Stack>
      <Box sx={{ ml: { xs: 0, sm: 4.5 } }}>
        <Box
          sx={{
            display: 'flex',
            height: 10,
            borderRadius: 999,
            overflow: 'hidden',
            bgcolor: alpha(theme.palette.text.primary, 0.07),
          }}
        >
          {segments
            .filter(segment => segment.value > 0)
            .map(segment => (
              <Tooltip key={segment.key} title={`${segment.label}: ${formatCount(segment.value)}`} arrow>
                <Box
                  sx={{
                    width: `${maxTotal > 0 ? (segment.value / maxTotal) * 100 : 0}%`,
                    height: '100%',
                    bgcolor: segment.color,
                    transition: 'width 200ms ease',
                    '&:hover': { filter: 'brightness(0.92)' },
                  }}
                />
              </Tooltip>
            ))}
        </Box>
        <Stack direction="row" spacing={1.5} flexWrap="wrap" useFlexGap sx={{ mt: 0.65 }}>
          {segments.map(segment => (
            <Stack key={segment.key} direction="row" spacing={0.55} alignItems="center">
              <Box
                sx={{
                  width: 6,
                  height: 6,
                  borderRadius: '50%',
                  bgcolor: segment.color,
                  opacity: segment.value > 0 ? 1 : 0.35,
                }}
              />
              <Typography variant="caption" color="text.secondary">
                {segment.label} {formatCount(segment.value)}
              </Typography>
            </Stack>
          ))}
        </Stack>
      </Box>
    </Box>
  )
}

export const StatsModal = ({ isOpen, onClose, projectIri, scoreTitle }) => {
  const theme = useTheme()
  const isCompact = useMediaQuery(theme.breakpoints.down('sm'))
  const statsQueryOptions = { skip: !isOpen || !projectIri, refetchOnMountOrArgChange: true }

  const {
    data: annotationCounts,
    isFetching: isFetchingAnnotationCounts,
    isError: isAnnotationCountsError,
  } = useGetAnnotationCountsQuery(projectIri, statsQueryOptions)

  const {
    data: projectStats,
    isFetching: isFetchingProjectStats,
    isError: isProjectStatsError,
  } = useGetProjectStatsQuery(projectIri, statsQueryOptions)

  const {
    data: conceptUsage,
    isFetching: isFetchingConceptUsage,
    isError: isConceptUsageError,
  } = useGetConceptUsageStatsQuery(projectIri, statsQueryOptions)

  const {
    data: contributorStats,
    isFetching: isFetchingContributorStats,
    isError: isContributorStatsError,
  } = useGetContributorStatsQuery(projectIri, statsQueryOptions)

  const {
    data: entityStats,
    isFetching: isFetchingEntityStats,
    isError: isEntityStatsError,
  } = useGetEntityUsageStatsQuery(projectIri, statsQueryOptions)

  const { data: models } = useGetModelsQuery(undefined, { skip: !isOpen })

  const metrics = useMemo(() => getContributionMetrics(projectStats || {}), [projectStats])
  const hierarchySlices = useMemo(() => getHierarchySlices(annotationCounts || {}), [annotationCounts])
  const modelUsage = useMemo(() => buildModelUsage(conceptUsage || [], models || []), [conceptUsage, models])
  const topConcepts = useMemo(
    () => buildTopConcepts(conceptUsage || [], models || [], TOP_CONCEPTS_LIMIT),
    [conceptUsage, models]
  )
  const topConceptByIri = useMemo(() => new Map(topConcepts.map(concept => [concept.iri, concept])), [topConcepts])
  const totalConceptUses = useMemo(() => modelUsage.reduce((total, model) => total + model.value, 0), [modelUsage])
  const distinctConceptCount = (conceptUsage || []).length
  const hierarchyTotal = hierarchySlices.reduce((total, slice) => total + slice.value, 0)
  const contributorRows = contributorStats || []
  const maxContributorTotal = contributorRows.reduce((max, row) => Math.max(max, row.total), 0)
  const entityRows = entityStats || []
  const entityByIri = useMemo(() => new Map(entityRows.map(row => [row.entity, row])), [entityRows])

  const isAnyFetching =
    isFetchingAnnotationCounts ||
    isFetchingProjectStats ||
    isFetchingConceptUsage ||
    isFetchingContributorStats ||
    isFetchingEntityStats
  const hasAnyError =
    isAnnotationCountsError || isProjectStatsError || isConceptUsageError || isContributorStatsError || isEntityStatsError
  const hasLoadedData = Boolean(
    projectStats || annotationCounts || conceptUsage || contributorStats || entityStats
  )
  const isInitialLoading = isAnyFetching && !hasLoadedData

  return (
    <Dialog
      open={isOpen}
      onClose={onClose}
      maxWidth="lg"
      fullWidth
      fullScreen={isCompact}
      sx={{
        '& .MuiDialog-paper': {
          borderRadius: isCompact ? 0 : 4,
          bgcolor: theme.palette.grey[50],
          backgroundImage: 'none',
          overflow: 'hidden',
        },
      }}
    >
      <DialogTitle sx={{ p: { xs: 2, sm: 2.5 }, bgcolor: 'background.paper' }}>
        <Stack direction="row" spacing={1.5} alignItems="center">
          <Avatar
            sx={{
              width: 42,
              height: 42,
              bgcolor: alpha(theme.palette.primary.main, 0.12),
              color: 'primary.main',
            }}
          >
            <Insights />
          </Avatar>
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="h6" component="div" sx={{ fontWeight: 700, lineHeight: 1.25 }}>
              Contributions dashboard
            </Typography>
            <Typography variant="body2" color="text.secondary" noWrap>
              {scoreTitle ? `Analytical project · ${scoreTitle}` : 'Project statistics and annotations'}
            </Typography>
          </Box>
        </Stack>
      </DialogTitle>
      <Divider />

      <DialogContent sx={{ px: { xs: 2, sm: 3 }, py: { xs: 2, sm: 2.5 } }}>
        {isInitialLoading ? (
          <Stack alignItems="center" justifyContent="center" spacing={1.5} sx={{ py: 9 }}>
            <CircularProgress size={30} />
            <Typography variant="body2" color="text.secondary">
              Loading project statistics…
            </Typography>
          </Stack>
        ) : !projectIri ? (
          <EmptyChart message="Select an analytical project to see its statistics." minHeight={260} />
        ) : (
          <>
            {isAnyFetching && <LinearProgress sx={{ height: 2, mb: 2, borderRadius: 2, opacity: 0.75 }} />}
            {hasAnyError && (
              <Alert severity="warning" variant="outlined" sx={{ mb: 2, borderRadius: 2 }}>
                Some statistics could not be loaded. The figures that are available are shown below.
              </Alert>
            )}

            <Box component="section" sx={{ mb: 3.5 }}>
              <SectionHeading
                title="Contribution summary"
                description="What the project contains and who is contributing."
              />
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, minmax(0, 1fr))' },
                  gap: 1.5,
                }}
              >
                {metrics.map(metric => (
                  <MetricCard key={metric.key} metric={metric} />
                ))}
              </Box>

              <Box sx={{ ...cardSx, mt: 2 }}>
                <Stack
                  direction={{ xs: 'column', sm: 'row' }}
                  spacing={1}
                  justifyContent="space-between"
                  alignItems={{ xs: 'flex-start', sm: 'center' }}
                >
                  <Box>
                    <Typography variant="subtitle1" fontWeight={700} lineHeight={1.3}>
                      Activity by contributor
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      Top contributors by selections, comments and concept tags.
                    </Typography>
                  </Box>
                  <LegendDots items={CONTRIBUTION_LEGEND} />
                </Stack>
                {contributorRows.length ? (
                  <Stack spacing={1.9} sx={{ mt: 2.25 }}>
                    {contributorRows.map(row => (
                      <ContributorActivityRow key={row.contributor} row={row} maxTotal={maxContributorTotal} />
                    ))}
                  </Stack>
                ) : (
                  <EmptyChart message="No contributor activity has been recorded for this project yet." />
                )}
              </Box>
            </Box>

            <Box component="section" sx={{ mb: 3.5 }}>
              <SectionHeading
                title="Concepts by theoretical model"
                description="Concept tags are attributed to the model they come from, keeping each concept's origin visible."
              />
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1fr) minmax(0, 1.08fr)' },
                  gap: 2,
                }}
              >
                <Box sx={cardSx}>
                  <Typography variant="subtitle1" fontWeight={700} lineHeight={1.3}>
                    Uses by theoretical model
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Share of concept tags across each model.
                  </Typography>
                  {modelUsage.length ? (
                    <Box
                      sx={{
                        display: 'grid',
                        gridTemplateColumns: { xs: '1fr', sm: '184px minmax(0, 1fr)' },
                        gap: 2,
                        alignItems: 'center',
                        mt: 2,
                      }}
                    >
                      <DonutChart
                        data={modelUsage}
                        total={totalConceptUses}
                        centerLabel="concept tags"
                        valueFormatter={value =>
                          `${formatCount(value)} ${Number(value) === 1 ? 'concept tag' : 'concept tags'}`
                        }
                      />
                      <ModelUsageLegend items={modelUsage} total={totalConceptUses} />
                    </Box>
                  ) : (
                    <EmptyChart message="No concept tags yet. Assign a concept from a theoretical model to see where concepts come from." />
                  )}
                </Box>

                <Box sx={cardSx}>
                  <Stack direction="row" spacing={1} justifyContent="space-between" alignItems="flex-start">
                    <Box>
                      <Typography variant="subtitle1" fontWeight={700} lineHeight={1.3}>
                        Most used concepts
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        Each label shows the concept and its theoretical model.
                      </Typography>
                    </Box>
                    {topConcepts.length > 0 && (
                      <Typography variant="caption" color="text.secondary" sx={{ flexShrink: 0, mt: 0.25 }}>
                        {topConcepts.length === distinctConceptCount
                          ? `${formatCount(distinctConceptCount)} concepts`
                          : `Top ${topConcepts.length} of ${formatCount(distinctConceptCount)}`}
                      </Typography>
                    )}
                  </Stack>
                  {topConcepts.length ? (
                    <>
                      <Box sx={{ width: '100%', mt: 1.5 }}>
                        <BarChart
                          layout="horizontal"
                          height={Math.max(190, topConcepts.length * 46 + 12)}
                          dataset={topConcepts}
                          series={[
                            {
                              dataKey: 'uses',
                              label: 'Uses',
                              colorGetter: ({ dataIndex }) =>
                                topConcepts[dataIndex]?.color || theme.palette.primary.main,
                              barLabel: item => (item.value ? formatCount(item.value) : null),
                              barLabelPlacement: 'outside',
                              valueFormatter: value =>
                                `${formatCount(value)} ${Number(value) === 1 ? 'use' : 'uses'}`,
                            },
                          ]}
                          xAxis={[
                            {
                              scaleType: 'linear',
                              position: 'none',
                              disableLine: true,
                              disableTicks: true,
                            },
                          ]}
                          yAxis={[
                            {
                              scaleType: 'band',
                              dataKey: 'iri',
                              disableLine: true,
                              disableTicks: true,
                              width: isCompact ? 142 : 188,
                              tickLabelStyle: {
                                fill: theme.palette.text.secondary,
                                fontSize: isCompact ? 10.5 : 11.5,
                              },
                              valueFormatter: iri => {
                                const concept = topConceptByIri.get(iri)
                                return concept ? `${concept.label}\n${concept.modelName}` : removeBaseIri(iri)
                              },
                            },
                          ]}
                          hideLegend
                          margin={{ top: 4, bottom: 4, left: 4, right: isCompact ? 30 : 42 }}
                          grid={{ vertical: false, horizontal: false }}
                          borderRadius={5}
                          slotProps={{
                            tooltip: { trigger: 'axis' },
                            barLabel: { style: { fill: theme.palette.text.secondary, fontSize: 11 } },
                          }}
                        />
                      </Box>
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
                        Bar colour identifies the theoretical model. Hover a bar for the concept and its uses.
                      </Typography>
                    </>
                  ) : (
                    <EmptyChart message="No concept usage yet. Concept tags assigned in this project will appear here." />
                  )}
                </Box>
              </Box>
            </Box>

            <Box component="section">
              <SectionHeading
                title="Selection structure"
                description="How selections are nested and which selections carry the most annotations."
              />
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 0.92fr) minmax(0, 1.08fr)' },
                  gap: 2,
                }}
              >
                <Box sx={cardSx}>
                  <Typography variant="subtitle1" fontWeight={700} lineHeight={1.3}>
                    Top-level vs nested
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Selections split by their place in the hierarchy.
                  </Typography>
                  {hierarchyTotal > 0 ? (
                    <Box
                      sx={{
                        display: 'grid',
                        gridTemplateColumns: { xs: '1fr', sm: '176px minmax(0, 1fr)' },
                        gap: 2,
                        alignItems: 'center',
                        mt: 2,
                      }}
                    >
                      <DonutChart
                        data={hierarchySlices}
                        total={hierarchyTotal}
                        centerLabel="selections"
                        size={176}
                        valueFormatter={value =>
                          `${formatCount(value)} ${Number(value) === 1 ? 'selection' : 'selections'}`
                        }
                      />
                      <HierarchyLegend items={hierarchySlices} total={hierarchyTotal} />
                    </Box>
                  ) : (
                    <EmptyChart message="No selections have been recorded for this project yet." />
                  )}
                </Box>

                <Box sx={cardSx}>
                  <Stack
                    direction={{ xs: 'column', sm: 'row' }}
                    spacing={1}
                    justifyContent="space-between"
                    alignItems={{ xs: 'flex-start', sm: 'center' }}
                  >
                    <Box>
                      <Typography variant="subtitle1" fontWeight={700} lineHeight={1.3}>
                        Most annotated selections
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        Selections ranked by their concept tags and comments.
                      </Typography>
                    </Box>
                    <LegendDots
                      items={[
                        { key: 'concepts', label: 'Concept tags', color: CONTRIBUTION_COLORS.concepts },
                        { key: 'comments', label: 'Comments', color: CONTRIBUTION_COLORS.comments },
                      ]}
                    />
                  </Stack>
                  {entityRows.length ? (
                    <>
                      <Box sx={{ width: '100%', mt: 1.5 }}>
                        <BarChart
                          layout="horizontal"
                          height={Math.max(190, entityRows.length * 42 + 12)}
                          dataset={entityRows}
                          series={[
                            {
                              dataKey: 'concepts',
                              label: 'Concept tags',
                              stack: 'activity',
                              color: CONTRIBUTION_COLORS.concepts,
                              valueFormatter: value =>
                                `${formatCount(value)} ${Number(value) === 1 ? 'tag' : 'tags'}`,
                            },
                            {
                              dataKey: 'comments',
                              label: 'Comments',
                              stack: 'activity',
                              color: CONTRIBUTION_COLORS.comments,
                              valueFormatter: value =>
                                `${formatCount(value)} ${Number(value) === 1 ? 'comment' : 'comments'}`,
                            },
                          ]}
                          xAxis={[
                            {
                              scaleType: 'linear',
                              position: 'none',
                              disableLine: true,
                              disableTicks: true,
                            },
                          ]}
                          yAxis={[
                            {
                              scaleType: 'band',
                              dataKey: 'entity',
                              disableLine: true,
                              disableTicks: true,
                              width: isCompact ? 132 : 156,
                              tickLabelStyle: {
                                fill: theme.palette.text.secondary,
                                fontSize: isCompact ? 10.5 : 11.5,
                              },
                              valueFormatter: entity => {
                                const selection = entityByIri.get(entity)
                                const shortId = getUuid(entity || '').slice(0, 8)
                                const total = selection?.total || 0
                                return `Selection ${shortId}\n${formatCount(total)} ${
                                  total === 1 ? 'contribution' : 'contributions'
                                }`
                              },
                            },
                          ]}
                          hideLegend
                          margin={{ top: 4, bottom: 4, left: 4, right: 16 }}
                          grid={{ vertical: false, horizontal: false }}
                          borderRadius={4}
                          slotProps={{ tooltip: { trigger: 'axis' } }}
                        />
                      </Box>
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
                        Each bar stacks the concept tags and comments assigned to one selection.
                      </Typography>
                    </>
                  ) : (
                    <EmptyChart message="No concept tags or comments have been assigned yet." />
                  )}
                </Box>
              </Box>
            </Box>
          </>
        )}
      </DialogContent>

      <DialogActions
        sx={{
          px: { xs: 2, sm: 3 },
          py: 1.75,
          bgcolor: 'background.paper',
          borderTop: '1px solid',
          borderColor: 'divider',
        }}
      >
        <Button
          onClick={onClose}
          size="small"
          variant="outlined"
          sx={{ borderRadius: 2, textTransform: 'none', px: 2.25, fontWeight: 600 }}
        >
          Close
        </Button>
      </DialogActions>
    </Dialog>
  )
}
