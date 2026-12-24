import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react'

const remoteModelsQuery = fetchBaseQuery({
  baseUrl: 'https://gitlab.huma-num.fr/api/v4/projects/3940/jobs/artifacts/main/raw/public/models.json?job=models',
})

const cachedModelsQuery = fetchBaseQuery({
  baseUrl: `${import.meta.env.BASE_URL}models.json`,
})

const baseQueryWithFallback = async (args, api, extraOptions) => {
  const remoteResult = await remoteModelsQuery(args, api, extraOptions)

  if (!remoteResult.error && Array.isArray(remoteResult.data)) return remoteResult

  return cachedModelsQuery(args, api, extraOptions)
}

export const models = createApi({
  reducerPath: 'models',
  baseQuery: baseQueryWithFallback,
  endpoints: builder => ({
    getModels: builder.query({ query: () => ({}) }),
  }),
})

export default models

export const { useGetModelsQuery } = models
