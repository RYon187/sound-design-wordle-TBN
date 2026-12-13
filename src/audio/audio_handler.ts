/*

Handles the pipeline that ultimately computes a similarity score between a user uploaded sample and the reference audio

Stages (in order):

1 --- Extraction ---

- Pitch measurements
- RMS amplitude measurements
- Duration
- MFCC coefficients
- Waveform samples

2 --- Adjustments/Alignments ---

- Normalization
- Calculate offset for maximal overlap 

3 --- Similarity Calculations ---

- Pitch similarity
- Duration similarity
- Spectral similarity
- Waveform similarity

4 --- Weighted Average ---

- Compute weighted average with predetermined coefficients

5 --- Return Value ---

*/