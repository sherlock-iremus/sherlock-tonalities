import { BookmarkBorder, ChatBubbleOutline, Download, FolderOutlined, LabelOutlined, PeopleOutline } from '@mui/icons-material'
import {
  Alert,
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
  List,
  ListItem,
  ListItemIcon,
  ListItemText,
  Stack,
  Typography,
  useMediaQuery,
} from '@mui/material'
import { useTheme } from '@mui/material/styles'
import { BarChart } from '@mui/x-charts/BarChart'
import { useState } from 'react'
import { useGetGlobalStatsQuery } from '../../services/sparql'
import {
  CONTRIBUTION_COLORS,
  buildGlobalStatsCsv,
  formatCount,
  getGlobalStatsCsvFilename,
} from './statsUtils'

export const GlobalStatsModal = ({ isOpen, onClose }) => {
  const theme = useTheme()
  const isCompact = useMediaQuery(theme.breakpoints.down('sm'))
  const isBelowWide = useMediaQuery(theme.breakpoints.down('lg'))
  const [exportError, setExportError] = useState(false)
  const { data, isLoading, isFetching, isError, refetch } = useGetGlobalStatsQuery(undefined, {
    skip: !isOpen,
  })

  const summaryRows = data
    ? [
        {
          key: 'projects',
          label: 'Analytical projects',
          value: data.projects,
          icon: FolderOutlined,
        },
        {
          key: 'annotations',
          label: 'Annotations',
          value: data.annotations,
          icon: BookmarkBorder,
        },
        {
          key: 'contributors',
          label: 'Contributors',
          value: data.contributors,
          icon: PeopleOutline,
        },
        {
          key: 'comments',
          label: 'Analytical comments',
          value: data.comments,
          icon: ChatBubbleOutline,
        },
        {
          key: 'concepts',
          label: 'Concept tag occurrences',
          value: data.concepts,
          icon: LabelOutlined,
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

  const exportCsv = () => {
    if (!data) return
    setExportError(false)

    try {
      const csv = buildGlobalStatsCsv(data)
      const blob = new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = getGlobalStatsCsvFilename()
      link.style.display = 'none'
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 0)
    } catch (error) {
      console.error('Unable to export global statistics', error)
      setExportError(true)
    }
  }

  return (
    <Dialog open={isOpen} onClose={onClose} maxWidth="lg" fullWidth sx={{ '& .MuiPaper-root': { borderRadius: 3 } }}>
      <DialogTitle>Tonalities contributions</DialogTitle>
      <DialogContent>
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
            {exportError && (
              <Alert severity="error" sx={{ mb: 2, borderRadius: 3 }}>
                The CSV file could not be created. Please try again.
              </Alert>
            )}
            <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems="stretch">
              <Card
                elevation={1}
                sx={{
                  bgcolor: 'secondary.light',
                  borderRadius: 3,
                  flex: { md: '0 0 300px', lg: '0 0 340px' },
                  height: { md: 'auto' },
                }}
              >
                <CardHeader
                  disableTypography
                  title={<Typography variant="subtitle1">Global summary</Typography>}
                  subheader={
                    <Typography variant="body2" color="text.secondary">
                      Activity across all analytical projects.
                    </Typography>
                  }
                />
                <CardContent sx={{ pt: 0 }}>
                  <List dense disablePadding>
                    {summaryRows.map(({ key, label, value, icon: Icon }, index) => (
                      <ListItem key={key} disableGutters divider={index < summaryRows.length - 1}>
                        <ListItemIcon>
                          <Icon />
                        </ListItemIcon>
                        <ListItemText primary={label} />
                        <Typography variant="subtitle2">{formatCount(value)}</Typography>
                      </ListItem>
                    ))}
                  </List>
                </CardContent>
              </Card>

              <Card elevation={1} sx={{ borderRadius: 3, flex: 1, minWidth: 0, bgcolor: 'secondary.light' }}>
                <CardHeader
                  disableTypography
                  title={<Typography variant="subtitle1">Global contribution content</Typography>}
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
                      borderRadius={10}
                      height={188}
                      width={isCompact ? 200 : isBelowWide ? 400 : 620}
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
                      slotProps={{
                        tooltip: { trigger: 'item' },
                        barLabel: { style: { fill: theme.palette.text.secondary, fontSize: 11 } },
                      }}
                    />
                  </Stack>
                </CardContent>
              </Card>
            </Stack>
          </>
        ) : null}
      </DialogContent>
      <DialogActions sx={{ justifyContent: 'space-between' }}>
        <Button onClick={onClose} size="small">
          Go back
        </Button>
        <Button
          variant="contained"
          size="small"
          onClick={exportCsv}
          disabled={!data || isFetching}
          startIcon={<Download />}
        >
          Export CSV
        </Button>
      </DialogActions>
    </Dialog>
  )
}
