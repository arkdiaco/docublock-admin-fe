export interface SignerDisplay {
  name: string;
  repName: string;
}

export const signerDisplayOf = (signer: {
  businessName?: string;
  fullName?: string;
}): SignerDisplay => {
  const business = signer.businessName?.trim() ?? '';
  const person = signer.fullName?.trim() ?? '';
  return { name: business || person, repName: business ? person : '' };
};
