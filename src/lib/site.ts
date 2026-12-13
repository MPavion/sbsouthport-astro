import config from '../../site.config.json';
export const site = config;
export const town = config.town;

// Owner details from Site settings. Placeholders such as "[EMAIL]" count as not set.
const filled = (v?: string) => (v && !/^\[.*\]$/.test(v.trim()) ? v.trim() : '');
const op = (config as { operator?: { name?: string; companyNumber?: string; address?: string; operatesFrom?: string; email?: string } }).operator ?? {};
export const operator = {
  name: filled(op.name) || config.siteName,
  companyNumber: filled(op.companyNumber),
  address: filled(op.address),
  operatesFrom: filled(op.operatesFrom),
  email: filled(op.email),
};
/** e.g. "Martins Little Empire Ltd (company number 12345678)" */
export const operatorLine = operator.companyNumber ? `${operator.name} (company number ${operator.companyNumber})` : operator.name;
/** e.g. "registered office 5 Brayford Square, London E1 0SG. We operate from Southport." */
export const operatorWhere = [operator.address && `registered office ${operator.address}`, operator.operatesFrom && `operating from ${operator.operatesFrom}`].filter(Boolean).join(', ');
