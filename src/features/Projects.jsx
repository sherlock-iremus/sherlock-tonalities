import {
  Button,
  Chip,
  CircularProgress,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Stack,
  Typography,
} from '@mui/material'
import { useGetProjectsQuery } from '../services/sparql'
import { TextSnippet } from '@mui/icons-material'
import { getIri, getUuid } from '../utils'
import { useNavigate } from 'react-router-dom'
import { ContributorItem } from './items/ContributorItem'
import { useGetUserIdQuery } from '../services/service'

export const Projects = ({ meiUrl, setIsOpen, selectedScore }) => {
  const { data: userId } = useGetUserIdQuery()
  const { currentData: projects, isFetching } = useGetProjectsQuery(
    { scoreIri: meiUrl, userId: getIri(userId) },
    { skip: !meiUrl || !userId }
  )
  const navigate = useNavigate()

  if (projects && projects.length)
    return (
      <List dense>
        {projects.map(project => (
          <ListItem
            key={project.iri}
            disablePadding
            secondaryAction={<ContributorItem contributorIri={project.contributor} />}
          >
            <ListItemButton onClick={() => navigate(`/project/${getUuid(project.iri)}`)}>
              <ListItemIcon>
                <TextSnippet />
              </ListItemIcon>
              <ListItemText
                primary={
                  <>
                    {selectedScore?.scoreTitle}
                    <Chip size="small" label={project.label} sx={{ marginLeft: 1 }} />
                  </>
                }
                secondary={selectedScore?.scoreComposer}
              />
            </ListItemButton>
          </ListItem>
        ))}
      </List>
    )
  else
    return (
      <Stack flex={1} justifyContent="center" alignItems="center" padding={2} spacing={2}>
        {isFetching ? (
          <CircularProgress />
        ) : (
          <>
            <Typography textAlign="center" color="text.secondary" fontSize={14}>
              There is currently no created analytical project for this score
            </Typography>
            <Button size="small" onClick={setIsOpen}>
              Create new analytical project
            </Button>
          </>
        )}
      </Stack>
    )
}
