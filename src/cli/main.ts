#!/usr/bin/env node
import { Command } from 'commander';

import { VERSION } from '../version.js';
import { assemble } from './assemble.js';
import { createListCommand } from './list.js';
import { createSendCommand } from './send.js';

const deps = assemble();

const program = new Command();

program.name('zatura').version(VERSION);
program.addCommand(createSendCommand(deps));
program.addCommand(createListCommand(deps));

await program.parseAsync(process.argv);