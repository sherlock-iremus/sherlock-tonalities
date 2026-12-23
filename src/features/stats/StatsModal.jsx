import { BookmarkBorder, ChatBubbleOutline, Download, FiberManualRecord, LabelOutlined } from '@mui/icons-material'
import {
  Alert,
  Button,
  Card,
  CardContent,
  CardHeader,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Grid,
  LinearProgress,
  List,
  ListItem,
  ListItemAvatar,
  ListItemIcon,
  ListItemText,
  Stack,
  Typography,
  useMediaQuery,
} from '@mui/material'
import { useTheme } from '@mui/material/styles'
import { BarChart } from '@mui/x-charts/BarChart'
import { PieChart } from '@mui/x-charts/PieChart'
import { useMemo, useState } from 'react'
import { useStore } from 'react-redux'
import { useGetModelsQuery } from '../../services/models'
import {
  sparql,
  useGetAnnotationCountsQuery,
  useGetConceptUsageStatsQuery,
  useGetContributorQuery,
  useGetContributorStatsQuery,
  useGetEntityUsageStatsQuery,
  useGetProjectStatsQuery,
} from '../../services/sparql'
import { getUuid, removeBaseIri } from '../../utils'
import { ContributorItem } from '../items/ContributorItem'
import {
  CONTRIBUTION_COLORS,
  TOP_CONCEPTS_LIMIT,
  buildModelUsage,
  buildStatsCsv,
  buildTopConcepts,
  formatCount,
  formatPercent,
  getContributorLabel,
  getContributionMetrics,
  getHierarchySlices,
  getStatsCsvFilename,
} from './statsUtils'

const METRIC_ICONS = {
  selections: BookmarkBorder,
  comments: ChatBubbleOutline,
  concepts: LabelOutlined,
}

const SectionHeading = ({ title, description }) => (
  <Stack spacing={0.5}>
    <Typography variant="h6" component="h6">
      {title}
    </Typography>
    {description && (
      <Typography variant="body2" color="text.secondary">
        {description}
      </Typography>
    )}
  </Stack>
)

const EmptyChart = ({ message }) => (
  <Stack alignItems="center" justifyContent="center" spacing={1} py={2}>
    <Typography variant="body2" color="text.secondary" textAlign="center">
      {message}
    </Typography>
  </Stack>
)

const ChartCard = ({ title, subtitle, action, children }) => (
  <Card elevation={1} sx={{ borderRadius: 3, height: '100%' }}>
    <CardHeader
      disableTypography
      title={<Typography variant="subtitle1">{title}</Typography>}
      subheader={
        subtitle ? (
          <Typography variant="body2" color="text.secondary">
            {subtitle}
          </Typography>
        ) : undefined
      }
      action={action}
    />
    <CardContent sx={{ pt: 0 }}>{children}</CardContent>
  </Card>
)

const LegendChips = ({ items, ...stackProps }) => (
  <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap {...stackProps}>
    {items.map(item => (
      <Chip
        key={item.key || item.label}
        size="small"
        variant="outlined"
        icon={<FiberManualRecord fontSize="small" htmlColor={item.color} />}
        label={item.label}
      />
    ))}
  </Stack>
)

const BreakdownList = ({ items, total, getSecondary, sx }) => (
  <List dense disablePadding sx={sx}>
    {items.map(item => (
      <ListItem
        key={item.id}
        disableGutters
        secondaryAction={
          <Stack direction="row" spacing={1} alignItems="baseline">
            <Typography variant="subtitle2">{formatCount(item.value)}</Typography>
            <Typography variant="caption" color="text.secondary">
              {formatPercent(item.value, total)}%
            </Typography>
          </Stack>
        }
      >
        <ListItemIcon sx={{ minWidth: 24 }}>
          <FiberManualRecord sx={{ fontSize: 12, color: item.color }} />
        </ListItemIcon>
        <ListItemText primary={item.label} secondary={getSecondary ? getSecondary(item) : item.description} />
      </ListItem>
    ))}
  </List>
)

const DonutChart = ({ data, valueFormatter, size = 176 }) => {
  const visibleData = data.filter(item => Number(item.value) > 0)

  return (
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
          cornerRadius: 4,
          valueFormatter: valueFormatter || (value => formatCount(value)),
        },
      ]}
      slotProps={{ tooltip: { trigger: 'item' } }}
    />
  )
}

const ContributorActivityItem = ({ row, maxTotal, divider }) => {
  const { data: contributor } = useGetContributorQuery(row.contributor, { skip: !row.contributor })
  const name = getContributorLabel(contributor, row.contributor)
  const contributions = [
    {
      key: 'selections',
      value: row.selections,
      singular: 'selection',
      plural: 'selections',
      color: CONTRIBUTION_COLORS.selections,
    },
    {
      key: 'comments',
      value: row.comments,
      singular: 'comment',
      plural: 'comments',
      color: CONTRIBUTION_COLORS.comments,
    },
    {
      key: 'concepts',
      value: row.concepts,
      singular: 'concept tag',
      plural: 'concept tags',
      color: CONTRIBUTION_COLORS.concepts,
    },
  ]

  return (
    <ListItem alignItems="flex-start" disableGutters divider={divider}>
      <ListItemAvatar>
        <ContributorItem contributorIri={row.contributor} small />
      </ListItemAvatar>
      <ListItemText
        primary={name}
        secondaryTypographyProps={{ component: 'div' }}
        secondary={
          <Stack spacing={1}>
            <LinearProgress variant="determinate" value={maxTotal > 0 ? (row.total / maxTotal) * 100 : 0} />
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
              {contributions.map(contribution => (
                <Chip
                  key={contribution.key}
                  size="small"
                  variant="outlined"
                  icon={<FiberManualRecord fontSize="small" htmlColor={contribution.color} />}
                  label={`${formatCount(contribution.value)} ${
                    contribution.value === 1 ? contribution.singular : contribution.plural
                  }`}
                />
              ))}
            </Stack>
          </Stack>
        }
      />
      <Typography variant="subtitle2" color="text.primary" ml={2}>
        {formatCount(row.total)}
      </Typography>
    </ListItem>
  )
}

export const StatsModal = ({ isOpen, onClose, projectIri, scoreTitle }) => {
  const theme = useTheme()
  const store = useStore()
  const isCompact = useMediaQuery(theme.breakpoints.down('sm'))
  const [isExporting, setIsExporting] = useState(false)
  const [exportError, setExportError] = useState(false)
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

  const { data: models, isFetching: isFetchingModels } = useGetModelsQuery(undefined, { skip: !isOpen })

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
    isAnnotationCountsError ||
    isProjectStatsError ||
    isConceptUsageError ||
    isContributorStatsError ||
    isEntityStatsError
  const hasLoadedData = Boolean(projectStats || annotationCounts || conceptUsage || contributorStats || entityStats)
  const isInitialLoading = isAnyFetching && !hasLoadedData

  const exportCsv = async () => {
    if (!projectIri) return

    setIsExporting(true)
    setExportError(false)

    try {
      const contributorNames = new Map()
      await Promise.all(
        contributorRows.map(async row => {
          if (!row.contributor) return

          let request
          try {
            request = store.dispatch(sparql.endpoints.getContributor.initiate(row.contributor))
            const contributor = await request.unwrap()
            contributorNames.set(row.contributor, getContributorLabel(contributor, row.contributor))
          } catch {
            // The CSV still identifies contributors by IRI when their profile cannot be loaded.
          } finally {
            request?.unsubscribe()
          }
        })
      )

      const csv = buildStatsCsv({
        metrics,
        contributorStats: contributorRows,
        contributorNames,
        modelUsage,
        conceptUsage: conceptUsage || [],
        models: models || [],
        hierarchySlices,
        entityStats: entityRows,
      })
      const blob = new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = getStatsCsvFilename(scoreTitle)
      link.style.display = 'none'
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 0)
    } catch (error) {
      console.error('Unable to export project statistics', error)
      setExportError(true)
    } finally {
      setIsExporting(false)
    }
  }

  return (
    <Dialog open={isOpen} onClose={onClose} maxWidth="lg" fullWidth sx={{ '& .MuiPaper-root': { borderRadius: 3 } }}>
      <DialogTitle>
        {scoreTitle ? `Analytical project · ${scoreTitle}` : 'Project statistics and annotations'}
      </DialogTitle>

      <DialogContent sx={{ bgcolor: 'secondary.light' }}>
        {isInitialLoading ? (
          <Stack alignItems="center" justifyContent="center" spacing={1.5} p={8}>
            <CircularProgress size={30} />
            <Typography variant="body2" color="text.secondary">
              Loading project statistics…
            </Typography>
          </Stack>
        ) : !projectIri ? (
          <EmptyChart message="Select an analytical project to see its statistics." />
        ) : (
          <>
            {isAnyFetching && <LinearProgress sx={{ mb: 2 }} />}
            {hasAnyError && (
              <Alert severity="warning" sx={{ mb: 2, borderRadius: 3 }}>
                Some statistics could not be loaded. The figures that are available are shown below.
              </Alert>
            )}
            {exportError && (
              <Alert severity="error" sx={{ mb: 2, borderRadius: 3 }}>
                The CSV file could not be created. Please try again.
              </Alert>
            )}

            <Stack spacing={2} mt={1}>
              <Stack component="section" spacing={2}>
                <SectionHeading
                  title="Contribution summary"
                  description="What the project contains and who is contributing."
                />
                <Grid container spacing={2}>
                  <Grid item xs={12} md={5}>
                    <ChartCard
                      title="Contributions by type"
                      subtitle="Comments, selections and concept tags recorded in the project."
                    >
                      <List dense disablePadding>
                        {metrics.map((metric, index) => {
                          const Icon = METRIC_ICONS[metric.key]
                          return (
                            <ListItem key={metric.key} disableGutters divider={index < metrics.length - 1}>
                              <ListItemIcon>
                                <Icon />
                              </ListItemIcon>
                              <ListItemText primary={metric.label} />
                              <Typography variant="subtitle2">{formatCount(metric.value)}</Typography>
                            </ListItem>
                          )
                        })}
                      </List>
                    </ChartCard>
                  </Grid>

                  <Grid item xs={12} md={7}>
                    <ChartCard
                      title="Activity by contributor"
                      subtitle="Top contributors by selections, comments and concept tags."
                    >
                      {contributorRows.length ? (
                        <List dense disablePadding>
                          {contributorRows.map((row, index) => (
                            <ContributorActivityItem
                              key={row.contributor}
                              row={row}
                              maxTotal={maxContributorTotal}
                              divider={index < contributorRows.length - 1}
                            />
                          ))}
                        </List>
                      ) : (
                        <EmptyChart message="No contributor activity has been recorded for this project yet." />
                      )}
                    </ChartCard>
                  </Grid>
                </Grid>
              </Stack>

              <Stack component="section" spacing={2}>
                <SectionHeading
                  title="Concepts by theoretical model"
                  description="Concept tags are attributed to the model they come from, keeping each concept's origin visible."
                />
                <Grid container spacing={2}>
                  <Grid item xs={12} md={5}>
                    <ChartCard
                      title="Uses by theoretical model"
                      subtitle="Share of concept tags across each model."
                      action={
                        modelUsage.length ? (
                          <Chip size="small" variant="outlined" label={`${formatCount(totalConceptUses)} uses`} />
                        ) : undefined
                      }
                    >
                      {modelUsage.length ? (
                        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems="center">
                          <DonutChart
                            data={modelUsage}
                            valueFormatter={value => `${formatCount(value)} ${Number(value) === 1 ? 'use' : 'uses'}`}
                          />
                          <BreakdownList
                            items={modelUsage}
                            total={totalConceptUses}
                            getSecondary={item =>
                              `${formatCount(item.conceptCount)} ${item.conceptCount === 1 ? 'concept' : 'concepts'}`
                            }
                            sx={{ flex: 1, minWidth: 0 }}
                          />
                        </Stack>
                      ) : (
                        <EmptyChart message="No concept tags yet. Assign a concept from a theoretical model to see where concepts come from." />
                      )}
                    </ChartCard>
                  </Grid>

                  <Grid item xs={12} md={7}>
                    <ChartCard
                      title="Most used concepts"
                      subtitle="Each label shows the concept and its theoretical model."
                      action={
                        topConcepts.length ? (
                          <Chip
                            size="small"
                            variant="outlined"
                            label={
                              topConcepts.length === distinctConceptCount
                                ? `${formatCount(distinctConceptCount)} concepts`
                                : `Top ${topConcepts.length} of ${formatCount(distinctConceptCount)}`
                            }
                          />
                        ) : undefined
                      }
                    >
                      {topConcepts.length ? (
                        <>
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
                            borderRadius={4}
                            slotProps={{
                              tooltip: { trigger: 'axis' },
                              barLabel: { style: { fill: theme.palette.text.secondary, fontSize: 11 } },
                            }}
                          />
                          <Typography variant="caption" color="text.secondary" display="block" mt={1}>
                            Bar colour identifies the theoretical model. Hover a bar for the concept and its uses.
                          </Typography>
                        </>
                      ) : (
                        <EmptyChart message="No concept usage yet. Concept tags assigned in this project will appear here." />
                      )}
                    </ChartCard>
                  </Grid>
                </Grid>
              </Stack>

              <Stack component="section" spacing={2}>
                <SectionHeading
                  title="Selection structure"
                  description="How selections are nested and which selections carry the most annotations."
                />
                <Grid container spacing={2}>
                  <Grid item xs={12} md={5}>
                    <ChartCard
                      title="Top-level vs nested"
                      subtitle="Selections split by their place in the hierarchy."
                      action={
                        hierarchyTotal > 0 ? (
                          <Chip size="small" variant="outlined" label={`${formatCount(hierarchyTotal)} selections`} />
                        ) : undefined
                      }
                    >
                      {hierarchyTotal > 0 ? (
                        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems="center">
                          <DonutChart
                            data={hierarchySlices}
                            valueFormatter={value =>
                              `${formatCount(value)} ${Number(value) === 1 ? 'selection' : 'selections'}`
                            }
                          />
                          <BreakdownList items={hierarchySlices} total={hierarchyTotal} sx={{ flex: 1, minWidth: 0 }} />
                        </Stack>
                      ) : (
                        <EmptyChart message="No selections have been recorded for this project yet." />
                      )}
                    </ChartCard>
                  </Grid>

                  <Grid item xs={12} md={7}>
                    <ChartCard
                      title="Most annotated selections"
                      subtitle="Selections ranked by their concept tags and comments."
                    >
                      {entityRows.length ? (
                        <>
                          <LegendChips
                            mb={1.5}
                            items={[
                              { key: 'concepts', label: 'Concept tags', color: CONTRIBUTION_COLORS.concepts },
                              { key: 'comments', label: 'Comments', color: CONTRIBUTION_COLORS.comments },
                            ]}
                          />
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
                          <Typography variant="caption" color="text.secondary" display="block" mt={1}>
                            Each bar stacks the concept tags and comments assigned to one selection.
                          </Typography>
                        </>
                      ) : (
                        <EmptyChart message="No concept tags or comments have been assigned yet." />
                      )}
                    </ChartCard>
                  </Grid>
                </Grid>
              </Stack>
            </Stack>
          </>
        )}
      </DialogContent>

      <DialogActions sx={{ justifyContent: 'space-between' }}>
        <Button onClick={onClose} size="small">
          Go back
        </Button>
        <Button
          variant="contained"
          size="small"
          onClick={exportCsv}
          disabled={!projectIri || isInitialLoading || isAnyFetching || isFetchingModels || isExporting}
          startIcon={isExporting ? <CircularProgress size={16} color="inherit" /> : <Download />}
        >
          {isExporting ? 'Preparing CSV…' : 'Export CSV'}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
