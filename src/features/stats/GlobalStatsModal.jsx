import {
  BookmarkBorder,
  ChatBubbleOutline,
  FolderOutlined,
  LabelOutlined,
  PeopleOutline,
} from '@mui/icons-material'
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  CardHeader,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  LinearProgress,
  Stack,
  Typography,
  useMediaQuery,
} from '@mui/material'
import { useTheme } from '@mui/material/styles'
import { BarChart } from '@mui/x-charts/BarChart'
import { useGetGlobalStatsQuery } from '../../services/sparql'
import { CONTRIBUTION_COLORS, formatCount } from './statsUtils'

const MetricCard = ({ icon: Icon, label, value, color }) => (
  <Card elevation={1} sx={{ borderRadius: 3, height: '100%' }}>
    <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
      <Stack direction="row" spacing={1.25} alignItems="center">
        <Box
          sx={{
            alignItems: 'center',
            bgcolor: `${color}18`,
            borderRadius: 2,
            color,
            display: 'flex',
            flexShrink: 0,
            height: 36,
            justifyContent: 'center',
            width: 36,
          }}
        >
          <Icon fontSize="small" />
        </Box>
        <Box minWidth={0}>
          <Typography variant="h5" component="p" fontWeight={700} lineHeight={1.1}>
            {formatCount(value)}
          </Typography>
          <Typography variant="caption" color="text.secondary" display="block" lineHeight={1.3}>
            {label}
          </Typography>
        </Box>
      </Stack>
    </CardContent>
  </Card>
)

export const GlobalStatsModal = ({ isOpen, onClose }) => {
  const theme = useTheme()
  const isCompact = useMediaQuery(theme.breakpoints.down('sm'))
  const { data, isLoading, isFetching, isError, refetch } = useGetGlobalStatsQuery(undefined, {
    skip: !isOpen,
  })

  const metricCards = data
    ? [
        {
          key: 'projects',
          label: 'Analytical projects',
          value: data.projects,
          icon: FolderOutlined,
          color: '#607d8b',
        },
        {
          key: 'annotations',
          label: 'Annotations',
          value: data.annotations,
          icon: BookmarkBorder,
          color: CONTRIBUTION_COLORS.selections,
        },
        {
          key: 'contributors',
          label: 'Contributors',
          value: data.contributors,
          icon: PeopleOutline,
          color: '#7b1fa2',
        },
        {
          key: 'comments',
          label: 'Analytical comments',
          value: data.comments,
          icon: ChatBubbleOutline,
          color: CONTRIBUTION_COLORS.comments,
        },
        {
          key: 'concepts',
          label: 'Concept tag occurrences',
          value: data.concepts,
          icon: LabelOutlined,
          color: CONTRIBUTION_COLORS.concepts,
        },
      ]
    : []

  const contentRows = data
    ? [
        { label: 'Annotations', occurrences: data.annotations, color: CONTRIBUTION_COLORS.selections },
        { label: 'Concept tags', occurrences: data.concepts, color: CONTRIBUTION_COLORS.concepts },
        { label: 'Analytical comments', occurrences: data.comments, color: CONTRIBUTION_COLORS.comments },
      ]
    : []

  return (
    <Dialog open={isOpen} onClose={onClose} maxWidth="md" fullWidth sx={{ '& .MuiPaper-root': { borderRadius: 3 } }}>
      <DialogTitle>Tonalities contributions</DialogTitle>
      <DialogContent sx={{ bgcolor: 'secondary.light' }}>
        {isLoading ? (
          <Stack alignItems="center" justifyContent="center" spacing={1.5} py={8}>
            <CircularProgress size={28} />
            <Typography variant="body2" color="text.secondary">
              Loading global statistics…
            </Typography>
          </Stack>
        ) : isError && !data ? (
          <Alert
            severity="error"
            sx={{ borderRadius: 3 }}
            action={
              <Button color="inherit" size="small" onClick={refetch}>
                Retry
              </Button>
            }
          >
            Global statistics could not be loaded.
          </Alert>
        ) : data ? (
          <>
            {isFetching && <LinearProgress sx={{ mb: 2 }} />}
            {isError && (
              <Alert severity="warning" sx={{ mb: 2, borderRadius: 3 }}>
                Showing the last loaded statistics while the server is unavailable.
              </Alert>
            )}
            <Stack spacing={2}>
              <Box
                sx={{
                  display: 'grid',
                  gap: 1.5,
                  gridTemplateColumns: {
                    xs: '1fr',
                    sm: 'repeat(2, minmax(0, 1fr))',
                    md: 'repeat(5, minmax(0, 1fr))',
                  },
                }}
              >
                {metricCards.map(card => (
                  <MetricCard key={card.key} {...card} />
                ))}
              </Box>

              <Card elevation={1} sx={{ borderRadius: 3 }}>
                <CardHeader
                  disableTypography
                  title={<Typography variant="subtitle1">Contribution content</Typography>}
                  subheader={
                    <Typography variant="body2" color="text.secondary">
                      Recorded occurrences across all analytical projects.
                    </Typography>
                  }
                />
                <CardContent sx={{ pt: 0 }}>
                  <Stack alignItems="center">
                    <BarChart
                      layout="horizontal"
                      height={188}
                      width={isCompact ? 290 : 680}
                      dataset={contentRows}
                      series={[
                        {
                          dataKey: 'occurrences',
                          label: 'Occurrences',
                          colorGetter: ({ dataIndex }) => contentRows[dataIndex]?.color,
                          barLabel: item => (item.value ? formatCount(item.value) : null),
                          barLabelPlacement: 'outside',
                          valueFormatter: value => `${formatCount(value)} occurrences`,
                        },
                      ]}
                      xAxis={[{ scaleType: 'linear', position: 'none', disableLine: true, disableTicks: true }]}
                      yAxis={[
                        {
                          scaleType: 'band',
                          dataKey: 'label',
                          disableLine: true,
                          disableTicks: true,
                          width: isCompact ? 124 : 148,
                          tickLabelStyle: {
                            fill: theme.palette.text.secondary,
                            fontSize: isCompact ? 10.5 : 11.5,
                          },
                        },
                      ]}
                      hideLegend
                      margin={{ top: 4, bottom: 4, left: 4, right: isCompact ? 48 : 64 }}
                      grid={{ vertical: false, horizontal: false }}
                      borderRadius={4}
                      slotProps={{
                        tooltip: { trigger: 'item' },
                        barLabel: { style: { fill: theme.palette.text.secondary, fontSize: 11 } },
                      }}
                    />
                  </Stack>
                  <Typography variant="caption" color="text.secondary" display="block" textAlign="center" mt={1}>
                    Per-concept frequency breakdowns are not available in this global view yet.
                  </Typography>
                </CardContent>
              </Card>
            </Stack>
          </>
        ) : null}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} size="small">
          Go back
        </Button>
      </DialogActions>
    </Dialog>
  )
}
