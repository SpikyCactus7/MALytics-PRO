const prisma = require('../client');
const repo = require('../repositories/genreRankingRepo');
const { assertPositiveInt } = require('../catalogValidation');

async function getTopTitlesPerGenre(minVotes = 1) {
  assertPositiveInt(minVotes, 'minVotes');
  return repo.topThreePerGenre(prisma, minVotes);
}

module.exports = { getTopTitlesPerGenre };