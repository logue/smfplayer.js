import Meta from '@/Meta';
import PSGConverter from '@/PSGConverter';
import Player from '@/Sequencer';
import * as Parser from '@/parser';

const SMF = {
  Player,
  Parser,
  PSGConverter,
  version: Meta.version,
  build: Meta.date
};

export default SMF;
