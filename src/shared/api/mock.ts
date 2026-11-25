/**
 * The live staff API answers unless VITE_API_MOCK is "true", which serves the demo day and opens no
 * console socket. Nothing else changes between the two.
 */
export const USE_MOCK_API = import.meta.env.VITE_API_MOCK === 'true'
