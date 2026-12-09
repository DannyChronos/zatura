#!/usr/bin/env node
import { Command } from 'commander';

import { VERSION } from '../version.js';

const program = new Command();

program.name('zatura').version(VERSION);

program.parse();
