import {
  mockProfileEnvelope,
  mockDaily,
  mockInsights,
  mockFoundation,
  mockCalendar,
} from "./fixtures";

/**
 * Shared default implementations for every `@workspace/api-client-react`
 * hook the signed-in pages touch. Each test file passes the subset it
 * needs into `vi.mock("@workspace/api-client-react", () => ({ ... }))`.
 *
 * Centralising these here keeps payload shapes consistent across page
 * smoke tests so a generated-API change only has to be reflected in one
 * place.
 */
export const apiMocks = {
  // Today
  useGetMyProfile: () => ({ data: mockProfileEnvelope, isLoading: false }),
  useGetMyDaily: () => ({ data: mockDaily, isLoading: false, error: null }),
  getGetMyDailyQueryKey: () => ["my-daily"] as const,

  // Chart
  useGetMyInsights: () => ({ data: mockInsights, isLoading: false }),

  // Foundation
  useGetMyFoundation: () => ({
    data: mockFoundation,
    isLoading: false,
    isError: false,
    error: null,
  }),
  useRegenerateMyFoundation: () => ({
    mutate: () => {},
    mutateAsync: async () => {},
    isPending: false,
  }),
  getGetMyFoundationQueryKey: () => ["my-foundation"] as const,

  // Calendar
  useGetMyCalendar: () => ({ data: mockCalendar, isLoading: false }),
  useGetMyCalendarWindow: () => ({
    data: undefined,
    isLoading: false,
    isError: false,
  }),
  getGetMyCalendarWindowQueryKey: () => ["my-calendar-window"] as const,

  // Onboarding
  useUpsertMyProfile: () => ({
    mutate: () => {},
    mutateAsync: async () => {},
    isPending: false,
  }),
  useSearchLocations: () => ({ data: undefined, isLoading: false }),
  getSearchLocationsQueryKey: () => ["search-locations"] as const,
};
