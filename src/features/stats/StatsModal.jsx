import { Button, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from '@mui/material'
import { PieChart } from '@mui/x-charts/PieChart'
import { BarChart } from '@mui/x-charts/BarChart'
import {
  useGetAnnotationCountsQuery,
  useGetProjectStatsQuery,
  useGetConceptUsageStatsQuery,
} from '../../services/sparql'
import { useEffect } from 'react'
import { removeBaseIri } from '../../utils'

export const StatsModal = ({ isOpen, onClose, projectIri, scoreTitle }) => {
  const { data, refetch } = useGetAnnotationCountsQuery(projectIri, {
    skip: !projectIri,
  })

  const { data: projectData, refetch: projectRefetch } = useGetProjectStatsQuery(projectIri, { skip: !projectIri })

  const { data: conceptUsage, refetch: conceptRefetch } = useGetConceptUsageStatsQuery(projectIri, {
    skip: !projectIri,
  })

  useEffect(() => {
    if (isOpen) {
      refetch()
      projectRefetch()
      conceptRefetch()
    }
  }, [isOpen, refetch, projectRefetch, conceptRefetch])

  const sortedConcepts = [...(conceptUsage || [])]
    .sort((a, b) => b.count - a.count)
    .map((concept, index) => ({
      ...concept,
      id: index,
    }))

  return (
    <Dialog open={isOpen} onClose={onClose} sx={{ '& .MuiPaper-root': { borderRadius: 3 } }}>
      <DialogTitle>Contributions for {scoreTitle}</DialogTitle>

      <DialogContent>
        <Typography variant="h6" sx={{ mt: 3 }}>
          Concept usage
        </Typography>

        <BarChart
          yAxis={[{ data: [' '] }]}
          xAxis={[{ data: [' '] }]}
          series={[
            { label: 'Selections', data: [projectData?.annotations || 0] },
            { label: 'Comments', data: [projectData?.comments || 0] },
            { label: 'Concepts', data: [projectData?.concepts || 0] },
          ]}
          layout="horizontal"
          width={500}
          height={200}
          borderRadius={10}
          grid={{ vertical: false, horizontal: false }}
        />

        <Typography variant="h6" sx={{ mt: 3 }}>
          Contributions overview
        </Typography>

        <BarChart
          dataset={sortedConcepts}
          series={[
            {
              dataKey: 'count',
              label: 'Uses',
            },
          ]}
          xAxis={[
            {
              scaleType: 'band',
              dataKey: 'conceptIRI',
              valueFormatter: value => removeBaseIri(value),
              disableTicks: true,
              disableLine: true,
              tickLabelStyle: { display: 'none' },
            },
          ]}
          yAxis={[
            {
              disableTicks: true,
              disableLine: true,
              tickLabelStyle: { display: 'none' },
            },
          ]}
          leftAxis={null}
          bottomAxis={null}
          grid={{ horizontal: false, vertical: false }}
          borderRadius={10}
          width={500}
          height={300}
        />

        <Typography variant="h6" sx={{ mt: 3 }}>
          Hierarcival entities usage
        </Typography>

        <PieChart
          series={[
            {
              data: [
                {
                  id: 0,
                  value: data?.rootAnnotationsCount || 0,
                  label: 'Root selections',
                },
                {
                  id: 1,
                  value: data?.subAnnotationsCount || 0,
                  label: 'Sub-selections',
                },
              ],
              outerRadius: 100,
              innerRadius: 30,
              paddingAngle: 5,
              cornerRadius: 5,
            },
          ]}
          width={200}
          height={200}
        />
      </DialogContent>

      <DialogActions>
        <Button onClick={onClose} size="small">
          Go back
        </Button>
      </DialogActions>
    </Dialog>
  )
}
