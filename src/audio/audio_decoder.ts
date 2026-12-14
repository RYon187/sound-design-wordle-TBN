/* Decodes a given audio file and returns an AudioBuffer */

export default async function decodeAudio(file: Blob): Promise<AudioBuffer> {
    const audioContext = new AudioContext();

    try {
        const arrayBuffer = await file.arrayBuffer();
        return await audioContext.decodeAudioData(arrayBuffer);
    } finally {
        await audioContext.close();
    }
}