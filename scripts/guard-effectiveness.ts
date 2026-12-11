// Prints how each failure-class guard has held up: `yarn agents:effectiveness`.
// The weekly retro (learn-loop) pastes the output into its report.
import fs from 'fs'
import { report, type FailureClass } from '../src/lib/agents/effectiveness'

const { classes } = JSON.parse(fs.readFileSync('docs/agents/classes.json', 'utf8')) as { classes: FailureClass[] }
console.log(report(classes, new Date().toISOString().slice(0, 10)))
