// Keep each subquery on a single indexed predicate. In particular, avoid joining
// every assignment to both its type and value: that join takes ~35s globally.
// Comment assignments are identified by starting from the small literal set,
// and concept occurrences are the remaining P2 assignments.
export const getGlobalStats = () => `
PREFIX crm: <http://www.cidoc-crm.org/cidoc-crm/>
PREFIX dcterms: <http://purl.org/dc/terms/>

SELECT ?projects ?annotations ?assignments ?comments ?contributors
FROM <http://data-iremus.huma-num.fr/graph/tonalities-contributions>
WHERE {
  {
    SELECT (COUNT(*) AS ?projects)
    WHERE { ?project a crm:E7_Activity . }
  }

  {
    SELECT (COUNT(*) AS ?annotations)
    WHERE { ?annotation a crm:E28_Conceptual_Object . }
  }

  {
    SELECT (COUNT(*) AS ?assignments)
    WHERE { ?assignment crm:P177_assigned_property_of_type crm:P2_has_type . }
  }

  {
    SELECT (COUNT(*) AS ?comments)
    WHERE {
      {
        SELECT ?assignment
        WHERE {
          ?assignment crm:P141_assigned ?value .
          FILTER(isLiteral(?value))
        }
      }
      ?assignment crm:P177_assigned_property_of_type crm:P2_has_type .
    }
  }

  {
    SELECT (COUNT(DISTINCT ?contributor) AS ?contributors)
    WHERE { ?assignment dcterms:creator ?contributor . }
  }
}
`

// Aggregate in one pass over the project's assignments instead of scanning it once per metric.
export const getProjectStats = projectIri => `
PREFIX crm: <http://www.cidoc-crm.org/cidoc-crm/>

SELECT
  (SUM(IF(?type = crm:P67_refers_to, 1, 0)) AS ?annotations)
  (SUM(IF(?type = crm:P2_has_type && isLiteral(?value), 1, 0)) AS ?comments)
  (SUM(IF(?type = crm:P2_has_type && isIRI(?value), 1, 0)) AS ?concepts)
FROM <http://data-iremus.huma-num.fr/graph/tonalities-contributions>
WHERE {
  <${projectIri}> crm:P9_consists_of ?assignment .
  ?assignment crm:P177_assigned_property_of_type ?type .
  OPTIONAL { ?assignment crm:P141_assigned ?value . }
}
`

// Grouped per concept IRI, then attributed to models client-side from the shared models catalogue.
export const getConceptUsageStats = projectIri => `
PREFIX crm: <http://www.cidoc-crm.org/cidoc-crm/>

SELECT ?conceptIRI (COUNT(DISTINCT ?assignment) AS ?count)
FROM <http://data-iremus.huma-num.fr/graph/tonalities-contributions>
WHERE {
  <${projectIri}> crm:P9_consists_of ?assignment .
  ?assignment crm:P177_assigned_property_of_type crm:P2_has_type ;
              crm:P141_assigned ?conceptIRI .
  FILTER(isIRI(?conceptIRI))
}
GROUP BY ?conceptIRI
ORDER BY DESC(?count) ?conceptIRI
`

// Returns only the chart's top rows; grouping and limiting happen in the triplestore.
export const getContributorStats = (projectIri, limit = 6) => `
PREFIX crm: <http://www.cidoc-crm.org/cidoc-crm/>
PREFIX dcterms: <http://purl.org/dc/terms/>

SELECT ?contributor
  (SUM(IF(?type = crm:P67_refers_to, 1, 0)) AS ?selections)
  (SUM(IF(?type = crm:P2_has_type && isLiteral(?value), 1, 0)) AS ?comments)
  (SUM(IF(?type = crm:P2_has_type && isIRI(?value), 1, 0)) AS ?concepts)
  (SUM(IF(?type = crm:P67_refers_to || ?type = crm:P2_has_type, 1, 0)) AS ?total)
FROM <http://data-iremus.huma-num.fr/graph/tonalities-contributions>
WHERE {
  <${projectIri}> crm:P9_consists_of ?assignment .
  ?assignment crm:P177_assigned_property_of_type ?type ;
              dcterms:creator ?contributor .
  OPTIONAL { ?assignment crm:P141_assigned ?value . }
}
GROUP BY ?contributor
ORDER BY DESC(?total) ?contributor
LIMIT ${Math.min(Math.max(Number(limit) || 6, 1), 50)}
`

export const getEntityUsageStats = (projectIri, limit = 6) => `
PREFIX crm: <http://www.cidoc-crm.org/cidoc-crm/>

SELECT ?entity
  (SUM(IF(isIRI(?value), 1, 0)) AS ?concepts)
  (SUM(IF(isLiteral(?value), 1, 0)) AS ?comments)
  (COUNT(DISTINCT ?assignment) AS ?total)
FROM <http://data-iremus.huma-num.fr/graph/tonalities-contributions>
WHERE {
  <${projectIri}> crm:P9_consists_of ?assignment .
  ?assignment crm:P177_assigned_property_of_type crm:P2_has_type ;
              crm:P140_assigned_attribute_to ?entity ;
              crm:P141_assigned ?value .
}
GROUP BY ?entity
ORDER BY DESC(?total) ?entity
LIMIT ${Math.min(Math.max(Number(limit) || 6, 1), 50)}
`

export const getAnnotationCounts = projectIri => `
PREFIX crm: <http://www.cidoc-crm.org/cidoc-crm/>
SELECT (?rootCount - ?subCount AS ?rootAnnotationsCount) (?subCount AS ?subAnnotationsCount)
FROM <http://data-iremus.huma-num.fr/graph/tonalities-contributions>
WHERE {
  {
    SELECT (COUNT(DISTINCT ?root) AS ?rootCount) (COUNT(DISTINCT ?sub) AS ?subCount)
    WHERE {
      <${projectIri}> crm:P9_consists_of ?ann.
      OPTIONAL {
   		?ann crm:P177_assigned_property_of_type crm:P67_refers_to.
    	BIND(?ann AS ?root)
        }
      OPTIONAL {
        ?ann crm:P177_assigned_property_of_type crm:P106_is_composed_of.
        BIND(?ann AS ?sub)
      }
    }
  }
}
`

export const getCollaborativeIndividuals = projectIri => `
PREFIX crm: <http://www.cidoc-crm.org/cidoc-crm/>
PREFIX sherlock: <http://data-iremus.huma-num.fr/ns/sherlock#>
PREFIX dcterms: <http://purl.org/dc/terms/>
PREFIX iremus: <http://data-iremus.huma-num.fr/id/>

SELECT ?individual (GROUP_CONCAT(DISTINCT ?name; SEPARATOR=", ") AS ?authors) (GROUP_CONCAT(DISTINCT ?note; SEPARATOR=", ") AS ?notes)
FROM <http://data-iremus.huma-num.fr/graph/tonalities-contributions>
FROM <http://data-iremus.huma-num.fr/graph/users>
WHERE {
   	${projectIri} crm:P9_consists_of ?assignment.
    ?assignment crm:P177_assigned_property_of_type crm:P2_has_type.
    ?assignment crm:P140_assigned_attribute_to ?individual.
  	?link crm:P141_assigned ?individual.
  	?link crm:P140_assigned_attribute_to ?noteUri.
    BIND(STRAFTER(STR(?noteUri), "#") AS ?note)
  	?assignment dcterms:creator ?creator.
  	?creator crm:P1_is_identified_by ?identifier.
    ?identifier crm:P2_has_type iremus:73ea8d74-3526-4f6a-8830-dd369795650d.
    ?identifier crm:P190_has_symbolic_content ?name.
}
GROUP BY ?individual
HAVING (COUNT(DISTINCT ?creator) > 1)
`

export const getExternalAnnotations = projectIri => `
PREFIX crm: <http://www.cidoc-crm.org/cidoc-crm/>
PREFIX iremus: <http://data-iremus.huma-num.fr/id/>
SELECT ?assignment ?contributor ?individual
FROM <http://data-iremus.huma-num.fr/graph/tonalities-contributions>
WHERE {
    VALUES ?project { ${projectIri} }
   	?project crm:P14_carried_out_by ?creator.
   	?project crm:P9_consists_of ?assignment.
    ?assignment crm:P177_assigned_property_of_type crm:P2_has_type.
    ?assignment crm:P140_assigned_attribute_to ?individual.
    ?assignment crm:P14_carried_out_by ?contributor.
    FILTER (?creator != ?contributor)
}
`

export const getAnnotations = projectIri => `
PREFIX crm: <http://www.cidoc-crm.org/cidoc-crm/>
PREFIX dcterms: <http://purl.org/dc/terms/>
SELECT ?entity ?annotation ?date ?author ?noteId ?notes
FROM <http://data-iremus.huma-num.fr/graph/tonalities-contributions>
WHERE {
    {
        SELECT ?entity (MAX(?dates) AS ?date) (SAMPLE(?note) AS ?noteId) (COUNT(?note) AS ?notes)
        WHERE {
            <${projectIri}> crm:P9_consists_of ?annotation.

            ?annotation crm:P177_assigned_property_of_type crm:P67_refers_to ;
                crm:P140_assigned_attribute_to ?note ;
                crm:P141_assigned ?entity ;
                dcterms:created ?dates.

            NOT EXISTS {
                ?supAnnotation crm:P141_assigned ?entity ;
                    crm:P177_assigned_property_of_type crm:P106_is_composed_of.
            }
        }
        GROUP BY ?entity
    }
    ?annotation
        crm:P141_assigned ?entity ;
        dcterms:created ?date ;
        dcterms:creator ?author.
}
`

export const getFlatAnnotations = projectIri => `
PREFIX crm: <http://www.cidoc-crm.org/cidoc-crm/>
PREFIX dcterms: <http://purl.org/dc/terms/>
SELECT ?entity ?annotation ?date ?author ?notes ?concepts
FROM <http://data-iremus.huma-num.fr/graph/tonalities-contributions>
WHERE {
    {
        SELECT ?entity (MAX(?dates) AS ?date) (GROUP_CONCAT(?note; separator=", ") AS ?notes) (GROUP_CONCAT(?concept; separator=", ") AS ?concepts)
        WHERE {
            <${projectIri}> crm:P9_consists_of ?annotation.
            ?annotation
                crm:P177_assigned_property_of_type crm:P67_refers_to ;
                crm:P140_assigned_attribute_to ?note ;
                crm:P141_assigned ?entity ;
                dcterms:created ?dates.
        
            ?assignments crm:P140_assigned_attribute_to ?entity ;
                crm:P177_assigned_property_of_type crm:P2_has_type ;
                crm:P141_assigned ?concept.
        }
        GROUP BY ?entity
    }
    ?annotation
        crm:P141_assigned ?entity ;
        dcterms:created ?date ;
        dcterms:creator ?author.
}
`

export const getContributor = contributorIri => `
PREFIX crm: <http://www.cidoc-crm.org/cidoc-crm/>
PREFIX analysis: <http://modality-tonality.huma-num.fr/analysisOntology#>
SELECT ?contributor ?color ?emoji ?orcid ?name
FROM <http://data-iremus.huma-num.fr/graph/users>
WHERE {
    VALUES ?contributor { <${contributorIri}> }

    ?contributor crm:P1_is_identified_by ?unicode.
    ?unicode crm:P2_has_type <http://data-iremus.huma-num.fr/id/04242f64-fbb3-4b5b-bb2e-3ddd59eeea18>.
    ?unicode crm:P190_has_symbolic_content ?emoji.

    ?contributor crm:P1_is_identified_by ?hexcode.
    ?hexcode crm:P2_has_type <http://data-iremus.huma-num.fr/id/5f1bb74f-6ea0-4073-8b68-086f98454f1c>.
    ?hexcode crm:P190_has_symbolic_content ?color.

    ?contributor crm:P1_is_identified_by ?identifier.
    ?identifier crm:P2_has_type <http://data-iremus.huma-num.fr/id/d7ef2583-ff31-4913-9ed3-bc3a1c664b21>.
    ?identifier crm:P190_has_symbolic_content ?orcid.
    
    OPTIONAL {
        ?contributor crm:P1_is_identified_by ?surname.
        ?surname crm:P2_has_type <http://data-iremus.huma-num.fr/id/73ea8d74-3526-4f6a-8830-dd369795650d>.
        ?surname crm:P190_has_symbolic_content ?name.
    }
}`

export const getAnalyticalProject = analyticalProjectIri => `
PREFIX crm: <http://www.cidoc-crm.org/cidoc-crm/>
PREFIX sherlock: <http://data-iremus.huma-num.fr/ns/sherlock#>
SELECT * FROM <http://data-iremus.huma-num.fr/graph/tonalities-contributions>
WHERE {
    VALUES ?project { <${analyticalProjectIri}> }
    VALUES ?draft { <${DRAFT_PROJECT}> }
    ?project crm:P2_has_type <${ANALYTICAL_PROJECT}>.
    ?project crm:P1_is_identified_by ?label.
    ?project crm:P14_carried_out_by ?contributor.
    OPTIONAL { ?project crm:P3_has_note ?description }.
    OPTIONAL {
        ?project crm:P1_is_identified_by ?hexcode.
        ?hexcode crm:P2_has_type <http://data-iremus.huma-num.fr/id/5f1bb74f-6ea0-4073-8b68-086f98454f1c>.
        ?hexcode crm:P190_has_symbolic_content ?color.
    }
    OPTIONAL { ?project sherlock:has_privacy_type ?privacyType }.
    OPTIONAL { ?label crm:P190_has_symbolic_content ?content }.
}
LIMIT 1`

export const getScoreUrl = projectIri => `
PREFIX crm: <http://www.cidoc-crm.org/cidoc-crm/>
PREFIX sherlock: <http://data-iremus.huma-num.fr/ns/sherlock#>
SELECT ?url FROM <http://data-iremus.huma-num.fr/graph/tonalities-contributions>
WHERE {
    <${projectIri}> crm:P9_consists_of ?annotations.
    ?annotations sherlock:has_document_context ?url.
}
LIMIT 1`

export const getP140 = e13 => `
PREFIX crm: <http://www.cidoc-crm.org/cidoc-crm/>
SELECT * FROM <http://data-iremus.huma-num.fr/graph/tonalities-contributions>
WHERE { <${e13}> crm:P140_assigned_attribute_to ?p140 }
`

export const getAssignments = analyticalEntityIri => `
PREFIX crm: <http://www.cidoc-crm.org/cidoc-crm/>
PREFIX crm: <http://www.cidoc-crm.org/cidoc-crm/>
PREFIX dcterms: <http://purl.org/dc/terms/>

SELECT ?assignment ?p141 ?type ?author ?date ?annotation
FROM <http://data-iremus.huma-num.fr/graph/tonalities-contributions>
WHERE
{
  {
    SELECT ?assignment (MAX(?dates) AS ?timestamp) (SAMPLE(?e13) AS ?annotation)
    WHERE
    {
      ?assignment crm:P140_assigned_attribute_to <${analyticalEntityIri}>;
              crm:P141_assigned ?entity.
      OPTIONAL
      {
        ?e13 crm:P141_assigned ?entity;
                    crm:P177_assigned_property_of_type crm:P67_refers_to ;
                    dcterms:created ?dates.
      }
    }
    GROUP BY ?assignment
  }
  ?assignment crm:P141_assigned ?p141;
              crm:P177_assigned_property_of_type ?type;
              dcterms:creator ?author;
              dcterms:created ?date.
}
`

export const getIncomingAnnotation = e13 => `
PREFIX crm: <http://www.cidoc-crm.org/cidoc-crm/>
SELECT ?incoming ?incomingEntity ?p177 FROM <http://data-iremus.huma-num.fr/graph/tonalities-contributions>
WHERE {
    <${e13}> crm:P141_assigned ?entity.
    ?incoming crm:P141_assigned ?entity.
    ?incoming crm:P177_assigned_property_of_type crm:P106_is_composed_of.
    ?incoming crm:P140_assigned_attribute_to ?incomingEntity.
}
`

export const getProjects = ({ scoreIri, userId }) => `
PREFIX crm: <http://www.cidoc-crm.org/cidoc-crm/>
PREFIX sherlock: <http://data-iremus.huma-num.fr/ns/sherlock#>
PREFIX dcterms: <http://purl.org/dc/terms/>

SELECT ?project
       (SAMPLE(?projectLabel) AS ?label)
       (SAMPLE(?projectContributor) AS ?contributor)
       (SAMPLE(?projectContent) AS ?content)
FROM <http://data-iremus.huma-num.fr/graph/tonalities-contributions>
WHERE {
    ?annotation sherlock:has_document_context <${scoreIri}> ;
                crm:P177_assigned_property_of_type crm:P67_refers_to .

    ?project crm:P9_consists_of ?annotation ;
             crm:P1_is_identified_by ?projectLabel ;
             crm:P14_carried_out_by ?projectContributor ;
             sherlock:has_privacy_type ?type .

    FILTER (
        ?projectContributor = <${userId}> ||
        ?type = <${PUBLISHED_PROJECT}> ||
        EXISTS {
            ?project crm:P9_consists_of ?userContribution .
            ?userContribution dcterms:creator <${userId}> ;
                              crm:P177_assigned_property_of_type crm:P67_refers_to .
        }
    )

    OPTIONAL {
        ?projectLabel crm:P190_has_symbolic_content ?projectContent
    }
}
GROUP BY ?project
`

export const getPersonalProjects = userIri => `
PREFIX crm: <http://www.cidoc-crm.org/cidoc-crm/>
PREFIX sherlock: <http://data-iremus.huma-num.fr/ns/sherlock#>

SELECT ?project
       (SAMPLE(?name) AS ?label)
       (SAMPLE(?score) AS ?scoreIri)
FROM <http://data-iremus.huma-num.fr/graph/tonalities-contributions>
WHERE {
    ?project a crm:E7_Activity ;
             crm:P14_carried_out_by <${userIri}> ;
             crm:P1_is_identified_by ?name ;
             sherlock:has_privacy_type ?privacyType ;
             crm:P9_consists_of ?annotation .

    ?annotation crm:P177_assigned_property_of_type crm:P67_refers_to ;
                sherlock:has_document_context ?score .
}
GROUP BY ?project
`

export const getSharedProjects = userIri => `
PREFIX crm: <http://www.cidoc-crm.org/cidoc-crm/>
PREFIX sherlock: <http://data-iremus.huma-num.fr/ns/sherlock#>
PREFIX dcterms: <http://purl.org/dc/terms/>

SELECT ?project
       (SAMPLE(?name) AS ?label)
       (SAMPLE(?score) AS ?scoreIri)
FROM <http://data-iremus.huma-num.fr/graph/tonalities-contributions>
WHERE {
    ?project a crm:E7_Activity ;
             crm:P1_is_identified_by ?name ;
             sherlock:has_privacy_type ?privacyType .

    ?annotation dcterms:creator <${userIri}> ;
                crm:P177_assigned_property_of_type crm:P67_refers_to ;
                sherlock:has_document_context ?score .

    ?project crm:P9_consists_of ?annotation .

    FILTER NOT EXISTS {
        ?project crm:P14_carried_out_by <${userIri}> .
    }
}
GROUP BY ?project
`

export const exportProject = ({ projectIri, scoreIri }) => `
PREFIX crm: <http://www.cidoc-crm.org/cidoc-crm/>
PREFIX sherlock: <http://data-iremus.huma-num.fr/ns/sherlock#>
PREFIX dcterms: <http://purl.org/dc/terms/>
PREFIX iremus: <http://data-iremus.huma-num.fr/id/>
PREFIX guillotel: <https://w3id.org/polifonia/ontology/modal-tonal/Cadences_FilaberGuillotelGurrieri_2023#>
PREFIX guillotel2023: <https://w3id.org/polifonia/ontology/modal-tonal/Cadences_FilaberGuillotelGurrieri_2023#>
PREFIX manganisabaino: <https://w3id.org/polifonia/ontology/modal-tonal/Mangani-Sabaino_TextMusic/>
PREFIX interpretation: <https://w3id.org/polifonia/ontology/music-analysis/interpretation/>
PREFIX oldFugue: <https://w3id.org/polifonia/ontology/modal-tonal/Fugue#>
PREFIX fugue: <https://w3id.org/polifonia/ontology/modal-tonal/Fugue/>
PREFIX zarlino: <https://w3id.org/polifonia/ontology/music-analysis/zarlino/>
PREFIX chordsCommonPractices: <https://w3id.org/polifonia/ontology/music-analysis/chordsCommonPractice/>
PREFIX corpus: <${scoreIri.substring(0, scoreIri.lastIndexOf('/'))}/>
PREFIX mei: <${scoreIri}#>
CONSTRUCT {
    ?s ?p ?o.
    ?score a crm:E1_CRM_Entity.
}
FROM <http://data-iremus.huma-num.fr/graph/tonalities-contributions>
FROM <http://data-iremus.huma-num.fr/graph/users>
WHERE
{ 
    {
        <${projectIri}> ?t ?s.
        ?s ?p ?o.
    }
    UNION
    {
        VALUES ?s { <${projectIri}> }
        ?s ?p ?o.
    }
    UNION
    {
        <${projectIri}> crm:P14_carried_out_by ?user.
        ?user crm:P1_is_identified_by ?s.
        ?s crm:P2_has_type iremus:73ea8d74-3526-4f6a-8830-dd369795650d.
        ?s ?p ?o.
    }
    UNION
    {
        <${projectIri}> crm:P14_carried_out_by ?user.
        ?user crm:P1_is_identified_by ?s.
        ?s crm:P2_has_type iremus:d7ef2583-ff31-4913-9ed3-bc3a1c664b21.
        ?s ?p ?o.
    }
    UNION
    {
        <${projectIri}> crm:P9_consists_of ?observation.
        ?observation crm:P177_assigned_property_of_type crm:P2_has_type.
        ?observation sherlock:has_document_context ?score.
    }
 }
`

export const exportProjectToMeta = projectIri => `
PREFIX iremus: <http://data-iremus.huma-num.fr/id/>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
PREFIX core: <https://w3id.org/polifonia/ontology/core/>
PREFIX mm: <https://w3id.org/polifonia/ontology/music-meta/>
PREFIX mr: <https://w3id.org/polifonia/ontology/music-representation/>
PREFIX crm: <http://www.cidoc-crm.org/cidoc-crm/>
PREFIX sherlock: <http://data-iremus.huma-num.fr/ns/sherlock#>
PREFIX dcterms: <http://purl.org/dc/terms/>
PREFIX guillotel2022: <http://modality-tonality.huma-num.fr/Guillotel_2022#>
PREFIX zarlino1558: <https://w3id.org/polifonia/ontology/modal-tonal#>
PREFIX praetorius1619: <http://modality-tonality.huma-num.fr/static/ontologies/modalityTonality_Praetorius#>
PREFIX owl: <http://www.w3.org/2002/07/owl#>
CONSTRUCT {
    ?project a mr:Analysis.
    ?project mr:involvesAnalyst ?analyst.
    ?project core:title ?label.
    ?project mr:hasAnnotation ?annotation.

    ?analyst a core:Person.
    ?analyst owl:sameAs ?orcid.

    ?score a mr:MusicContent.
    ?score a mm:DigitalScore.
    ?score mr:hasAnnotation ?annotation.
    ?score mr:hasFragment ?notes.

    ?annotation a mr:Annotation.
    ?annotation mr:describesFragment ?notes.
    ?annotation mr:hasAnnotator ?annotator.
    ?annotation dcterms:created ?annotationDate.

    ?observation a mr:Observation.
    ?annotation mr:hasObservation ?observation.
    ?observation mr:hasSubject ?concept.
    ?observation dcterms:created ?observationDate.

    ?subAnnotation core:isDerivedFrom ?supAnnotation
}
FROM <http://data-iremus.huma-num.fr/graph/tonalities-contributions>
FROM <http://data-iremus.huma-num.fr/graph/users>
WHERE {
    VALUES ?project { <${projectIri}> }

    ?project dcterms:creator ?analyst.
    ?project crm:P1_is_identified_by ?label.
    ?project crm:P9_consists_of ?annotation.
    ?project crm:P9_consists_of ?observation.
    ?project crm:P9_consists_of ?linking.

    ?analyst crm:P1_is_identified_by ?analystId.
    ?analystId crm:P2_has_type iremus:d7ef2583-ff31-4913-9ed3-bc3a1c664b21.
    ?analystId crm:P190_has_symbolic_content ?orcidId.
    BIND(IRI(CONCAT("http://orcid.org/", ?orcidId)) AS ?orcid)

    ?annotation crm:P177_assigned_property_of_type crm:P67_refers_to.
    ?annotation crm:P140_assigned_attribute_to ?notes.
    ?annotation dcterms:creator ?annotator.
    ?annotation dcterms:created ?annotationDate.
    ?annotation crm:P141_assigned ?entity.
    
    ?observation crm:P140_assigned_attribute_to ?entity.
    ?observation crm:P177_assigned_property_of_type crm:P2_has_type.
    ?observation dcterms:created ?observationDate.
    ?observation crm:P141_assigned ?concept.
    ?observation sherlock:has_document_context ?score.

    OPTIONAL {
        ?linking crm:P177_assigned_property_of_type <crm:P106_is_composed_of>.
        ?linking crm:P141_assigned ?sub.
        ?linking crm:P140_assigned_attribute_to ?sup.
        ?subAnnotation crm:P141_assigned ?sub.
        ?subAnnotation crm:P177_assigned_property_of_type crm:P67_refers_to.
        ?supAnnotation crm:P141_assigned ?sup.
        ?supAnnotation crm:P177_assigned_property_of_type crm:P67_refers_to.
    }
}
`

export const NOTE = 'http://data-iremus.huma-num.fr/id/d2a536eb-4a95-484f-b13d-f597ac8ea2fd'
export const SELECTION = 'http://data-iremus.huma-num.fr/id/9d0388cb-a178-46b2-b047-b5a98f7bdf0b'
export const POSITIONNED_NOTE = 'http://data-iremus.huma-num.fr/id/689e148d-a97d-45b4-898d-c395a24884df'
export const VERTICALITY = 'http://data-iremus.huma-num.fr/id/90a2ae1e-0fbc-4357-ac8a-b4b3f2a06e86'
export const ANALYTICAL_ENTITY = 'http://data-iremus.huma-num.fr/id/6d72746a-9f28-4739-8786-c6415d53c56d'
export const SCORE = 'http://data-iremus.huma-num.fr/id/bf9dce29-8123-4e8e-b24d-0c7f134bbc8e'
export const SOFTWARE = 'http://data-iremus.huma-num.fr/id/29b00e39-75da-4945-b6c4-a0ca00f96f68'
export const ANNOTATION = 'http://data-iremus.huma-num.fr/id/82dbd157-20df-422c-88db-28d6075d99a1'
export const ANALYTICAL_PROJECT = 'http://data-iremus.huma-num.fr/id/21816195-6708-4bbd-a758-ee354bb84900'
export const DRAFT_PROJECT = 'http://data-iremus.huma-num.fr/id/cabe46bf-23d4-4392-aa20-b3eb21ad7dfd'
export const PUBLISHED_PROJECT = 'http://data-iremus.huma-num.fr/id/54a5cf00-a46a-4435-b893-6eda0cdc5462'
