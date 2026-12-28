import Meta from '@/Meta';
import * as Parser from '@/parser';
import PSGConverter from '@/PSGConverter';
import Player from '@/Sequencer';

const SMF = {
  Player,
  Parser,
  PSGConverter,
  version: Meta.version,
  build: Meta.date,
};

export default SMF;
