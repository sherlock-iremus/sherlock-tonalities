import { NewProject } from './NewProject'
import {
  Chip,
  Divider,
  Grid,
  IconButton,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  ListSubheader,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material'
import PolifoniaLogo from '../assets/polifonia.svg'
import GitHubIcon from '@mui/icons-material/GitHub'
import {
  Add,
  AddCircle,
  ChevronRight,
  Feedback,
  FolderShared,
  Help,
  Language,
  LibraryMusic,
  QueryStats,
} from '@mui/icons-material'
import { AccountMenu } from './AccountMenu'
import { useEffect, useMemo, useState } from 'react'
import { Intro } from './Intro'
import { useGetUserIdQuery } from '../services/service'
import { Projects } from './Projects'
import { PersonalProjects } from './PersonalProjects'
import { Input } from '../components/Input'
import { composers } from '../utils'
import { GlobalStatsModal } from './stats/GlobalStatsModal'
import { VirtualizedList } from './score/VirtualizedList'
import { SharedProjects } from './SharedProjects'

const remoteScoresUrl =
  'https://gitlab.huma-num.fr/api/v4/projects/3940/jobs/artifacts/main/raw/public/scores.json?job=scores'
const cachedScoresUrl = `${import.meta.env.BASE_URL}scores.json`

const fetchScores = async () => {
  for (const url of [remoteScoresUrl, cachedScoresUrl]) {
    try {
      const response = await fetch(url)
      if (!response.ok) continue

      const scores = await response.json()
      if (Array.isArray(scores)) return scores
    } catch {
      // Try the next source when a request fails or returns invalid JSON.
    }
  }

  throw new Error('Unable to load scores from GitLab or the local cache')
}

export const Landing = () => {
  const [scores, setScores] = useState([])
  const [isOpen, setIsOpen] = useState(false)
  const [selectedScoreId, setSelectedScoreId] = useState('')
  const [filter, setFilter] = useState('')
  const [selectedComposers, setSelectedComposers] = useState([])
  const { data: userId } = useGetUserIdQuery()
  const [isRecentOpen, setIsRecentOpen] = useState(false)
  const [isSharedProjectsOpen, setIsSharedProjectsOpen] = useState(false)

  const [isStatsOpen, setIsStatsOpen] = useState(false)

  const isScoreSelected = selectedScoreId && !isRecentOpen
  const selectedScore = useMemo(() => scores.find(e => e.meiUrl === selectedScoreId), [scores, selectedScoreId])

  const selectScore = scoreId => {
    setSelectedScoreId(scoreId)
    setIsRecentOpen(false)
    setIsSharedProjectsOpen(false)
  }

  const openRecent = () => {
    setSelectedScoreId('')
    setIsRecentOpen(true)
    setIsSharedProjectsOpen(false)
  }

  const openSharedProjects = () => {
    setSelectedScoreId('')
    setIsRecentOpen(false)
    setIsSharedProjectsOpen(true)
  }

  useEffect(() => {
    let isActive = true

    fetchScores()
      .then(scores => {
        if (isActive) setScores(scores)
      })
      .catch(error => console.error(error))

    return () => {
      isActive = false
    }
  }, [])

  return (
    <Stack height="100vh" justifyContent="space-between" alignItems="center" bgcolor="secondary.light">
      <GlobalStatsModal isOpen={isStatsOpen} onClose={() => setIsStatsOpen(false)} />
      <NewProject {...{ isOpen, score: selectedScore }} onClose={() => setIsOpen(false)} />
      <Stack alignSelf="stretch" direction="row" padding={2} justifyContent="space-between" alignItems="center">
        <img src={PolifoniaLogo} width="100px" />
        <Stack direction="row" spacing={1} alignItems="center">
          <Tooltip title="Statistics">
            <IconButton onClick={() => setIsStatsOpen(true)} size="small">
              <QueryStats />
            </IconButton>
          </Tooltip>

          <AccountMenu />
        </Stack>
      </Stack>
      <Stack borderRadius={3} bgcolor="white" boxShadow={1} marginX={4} minHeight={0}>
        <Stack direction="row" minHeight={0}>
          <Stack flex={1}>
            <Stack direction="row" justifyContent="space-between">
              <Stack direction="row" spacing={0.5} p={2}>
                <Typography variant="h5">Tonalities</Typography>
                <Typography fontSize={12} variant="h6">
                  2.1
                </Typography>
              </Stack>
              <Stack p={1}>
                <Tooltip title="Visit documentation">
                  <IconButton size="small" href="https://tonalities.gitpages.huma-num.fr">
                    <Help />
                  </IconButton>
                </Tooltip>
              </Stack>
            </Stack>
            <Intro />
          </Stack>
          {userId && (
            <Stack direction="row" flex={3}>
              <Divider orientation="vertical" />
              <Stack flex={1}>
                <ListSubheader>Available scores</ListSubheader>
                <ListItem
                  disablePadding
                  dense
                  secondaryAction={
                    <IconButton edge="end" disableRipple>
                      <ChevronRight />
                    </IconButton>
                  }
                >
                  <ListItemButton selected={isRecentOpen} onClick={openRecent}>
                    <ListItemIcon>
                      <LibraryMusic />
                    </ListItemIcon>
                    <ListItemText primary="My recent work" secondary="View recent analytical projects" />
                  </ListItemButton>
                </ListItem>
                <ListItem
                  disablePadding
                  dense
                  secondaryAction={
                    <IconButton edge="end" disableRipple>
                      <ChevronRight />
                    </IconButton>
                  }
                >
                  <ListItemButton selected={isSharedProjectsOpen} onClick={openSharedProjects}>
                    <ListItemIcon>
                      <FolderShared />
                    </ListItemIcon>
                    <ListItemText primary="Shared projects" secondary="View shared analytical projects" />
                  </ListItemButton>
                </ListItem>
                <Grid p={1}>
                  {Object.values(composers).map((composer, index) => (
                    <Chip
                      sx={{ margin: 0.2 }}
                      key={index}
                      size="small"
                      label={composer}
                      variant={selectedComposers.includes(composer) ? 'filled' : 'outlined'}
                      onClick={() =>
                        selectedComposers.includes(composer)
                          ? setSelectedComposers(selectedComposers.filter(e => e !== composer))
                          : setSelectedComposers([...selectedComposers, composer])
                      }
                    />
                  ))}
                </Grid>
                <Input
                  value={filter}
                  onChange={e => setFilter(e.target.value)}
                  placeholder="Search score by title..."
                />
                <VirtualizedList {...{ scores, selectedComposers, filter, selectedScoreId, selectScore }} />
              </Stack>
              <Divider orientation="vertical" />
              <Stack flex={1} minWidth={0}>
                {isRecentOpen ? (
                  <PersonalProjects {...{ userId, scores }} />
                ) : isSharedProjectsOpen ? (
                  <SharedProjects {...{ userId, scores }} />
                ) : isScoreSelected ? (
                  <Stack flex={1}>
                    <Stack direction="row" justifyContent="space-between" alignItems="center" pr={0.5}>
                      <ListSubheader sx={{ textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>
                        {`Analytical projects for ${selectedScore?.scoreTitle}`}
                      </ListSubheader>
                      <Stack>
                        <Tooltip title="Create new analytical project" onClick={() => setIsOpen(true)}>
                          <IconButton>
                            <Add />
                          </IconButton>
                        </Tooltip>
                      </Stack>
                    </Stack>
                    <Projects
                      meiUrl={selectedScoreId}
                      setIsOpen={() => setIsOpen(true)}
                      selectedScore={selectedScore}
                    />
                  </Stack>
                ) : (
                  <Stack flex={1} justifyContent="center" alignItems="center" p={2}>
                    <Typography textAlign="center" color="text.secondary" fontSize={14}>
                      No score selected, start by selecting one in the list or add MEI file
                    </Typography>
                    <Tooltip title="Add MEI from URL">
                      <IconButton onClick={() => setIsOpen(true)} color="primary">
                        <AddCircle />
                      </IconButton>
                    </Tooltip>
                  </Stack>
                )}
              </Stack>
            </Stack>
          )}
        </Stack>
      </Stack>
      <Stack alignSelf="end" direction="row" padding={2}>
        <Tooltip title="Polifonia website">
          <IconButton href="https://polifonia-project.eu/pilots/tonalities/">
            <Language />
          </IconButton>
        </Tooltip>
        <Tooltip title="Source code">
          <IconButton href="https://github.com/sherlock-iremus/sherlock-tonalities">
            <GitHubIcon />
          </IconButton>
        </Tooltip>
        <Tooltip title="Report a bug">
          <IconButton href="https://github.com/sherlock-iremus/sherlock-tonalities/issues/new">
            <Feedback />
          </IconButton>
        </Tooltip>
        <Tooltip title="Documentation">
          <IconButton href="https://tonalities.gitpages.huma-num.fr">
            <Help />
          </IconButton>
        </Tooltip>
      </Stack>
    </Stack>
  )
}
