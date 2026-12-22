import { randomInt } from 'node:crypto';
import { secretRateBasisPoints } from './full-set-allocation.js';

const basisPointsPerWhole = 10000;

export function calculateRandomBatch(quantity, secretRate, remainder) {
  const rateBasisPoints = secretRateBasisPoints(secretRate);
  if (!Number.isSafeInteger(quantity) || quantity < 1
    || !Number.isInteger(remainder) || remainder < 0 || remainder >= basisPointsPerWhole) {
    throw new RangeError('Random batch inputs are invalid');
  }

  const accumulated = remainder + quantity * rateBasisPoints;
  const secretCount = Math.floor(accumulated / basisPointsPerWhole);
  return {
    secretCount,
    regularCount: quantity - secretCount,
    remainder: accumulated % basisPointsPerWhole
  };
}

export function calculateRandomAvailability({
  seriesStock,
  regularStock,
  secretStock,
  secretRate,
  remainder
}) {
  const rateBasisPoints = secretRateBasisPoints(secretRate);
  if (![seriesStock, regularStock, secretStock].every(value => (
    Number.isSafeInteger(value) && value >= 0
  )) || !Number.isInteger(remainder) || remainder < 0 || remainder >= basisPointsPerWhole) {
    throw new RangeError('Random inventory inputs are invalid');
  }

  const limits = [seriesStock, regularStock + secretStock];
  if (rateBasisPoints > 0) {
    limits.push(Math.floor(
      (basisPointsPerWhole * (secretStock + 1) - 1 - remainder) / rateBasisPoints
    ));
  }
  if (rateBasisPoints < basisPointsPerWhole) {
    limits.push(Math.floor(
      (basisPointsPerWhole * regularStock + remainder)
        / (basisPointsPerWhole - rateBasisPoints)
    ));
  }
  return Math.max(0, Math.min(...limits));
}

function chooseWeightedFigure(figures, isSecret) {
  const eligible = figures.filter(figure => (
    figure.isSecret === isSecret && (figure.randomStock ?? 0) > 0
  ));
  const total = eligible.reduce((sum, figure) => sum + (figure.randomStock ?? 0), 0);
  if (total <= 0) return null;

  let roll = randomInt(total);
  for (const figure of eligible) {
    const stock = figure.randomStock ?? 0;
    if (roll < stock) return figure;
    roll -= stock;
  }
  return null;
}

export function allocateRandomFigures(figures, quantity, secretCount) {
  const outcomes = [
    ...Array(secretCount).fill(true),
    ...Array(quantity - secretCount).fill(false)
  ];
  for (let index = outcomes.length - 1; index > 0; index -= 1) {
    const swapIndex = randomInt(index + 1);
    [outcomes[index], outcomes[swapIndex]] = [outcomes[swapIndex], outcomes[index]];
  }

  return outcomes.map((isSecret, index) => {
    const figure = chooseWeightedFigure(figures, isSecret);
    if (!figure) {
      throw new Error(`Random ${isSecret ? 'Secret' : 'Regular'} Figure pool is inconsistent`);
    }
    figure.randomStock = (figure.randomStock ?? 0) - 1;
    return {
      figureId: figure.figureId,
      seriesId: figure.seriesId,
      figureName: figure.figureName,
      imageUrl: figure.imageUrl,
      isSecret: figure.isSecret,
      position: index + 1
    };
  });
}

export function calculateFullSetAvailability(enabled, requirements) {
  if (!enabled || !Array.isArray(requirements) || requirements.length === 0) return 0;
  return Math.min(...requirements.map(requirement => {
    const { figure, requiredQuantity } = requirement;
    if (!figure || figure.status !== 'ACTIVE'
      || !Number.isInteger(requiredQuantity) || requiredQuantity < 1) return 0;
    return Math.floor((figure.fullSetStock ?? 0) / requiredQuantity);
  }));
}
