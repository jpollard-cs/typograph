import { z } from 'zod'

// Zod's default JIT probe uses Function(), which strict browser CSPs must reject.
z.config({ jitless: true })
