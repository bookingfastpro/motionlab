package expo.modules.motionengine

import android.content.Context
import android.graphics.Color
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.text.SpannableString
import android.text.style.AbsoluteSizeSpan
import android.text.style.ForegroundColorSpan
import android.view.SurfaceView
import androidx.media3.common.*
import androidx.media3.common.audio.*
import androidx.media3.effect.*
import androidx.media3.transformer.*
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView
import org.json.JSONObject
import java.io.File
import kotlin.math.roundToLong

private fun JSONObject.us(key:String) = (getDouble(key)*1000000).roundToLong()
private fun JSONObject.list(key:String) = getJSONArray(key).let { array -> List(array.length()){ array.getJSONObject(it) } }

private fun composition(raw:String): Composition {
    val plan = JSONObject(raw)
    val root = File(requireNotNull(Uri.parse(plan.getString("root")).path))
    val width = plan.getInt("width")
    val height = plan.getInt("height")
    val length = plan.us("length")
    val sequences = mutableListOf<EditedMediaItemSequence>()
    val visual = plan.list("visual")
    val titles = visual.filter { it.has("title") }
    val videos = visual.filterNot { it.has("title") }
    fun lane(clips:List<JSONObject>, video:Boolean) {
        val track = if(video) C.TRACK_TYPE_VIDEO else C.TRACK_TYPE_AUDIO
        val seq = EditedMediaItemSequence.Builder(setOf(track))
        var cursor = 0L
        for(c in clips){
            val start = c.us("start")
            require(start >= cursor-1000) { "Superposition sur une même piste non prise en charge" }
            if(start > cursor+1000) seq.addGap(start-cursor)
            val file = File(root,c.getString("file"))
            require(file.canonicalFile.parentFile == root.canonicalFile && file.isFile)
            val source = MediaItem.Builder().setUri(Uri.fromFile(file))
            val image = c.has("imageFile")
            if(image) source.setImageDurationMs((c.us("end")-start)/1000)
            else source.setClippingConfiguration(MediaItem.ClippingConfiguration.Builder()
                .setStartPositionMs(c.us("from")/1000).setEndPositionMs(c.us("to")/1000).build())
            val item = EditedMediaItem.Builder(source.build()).setRemoveAudio(video).setRemoveVideo(!video)
            if(!image) item.setDurationUs(c.us("sourceDuration"))
            val speed = c.getDouble("speed").toFloat()
            if(!image && speed!=1f) item.setSpeed(object:SpeedProvider {
                override fun getSpeed(timeUs:Long)=speed
                override fun getNextSpeedChangeTimeUs(timeUs:Long)=C.TIME_UNSET
            })
            if(video){
                if(image) item.setFrameRate(plan.getInt("fps"))
                val fit = if(c.optBoolean("cover")) Presentation.LAYOUT_SCALE_TO_FIT_WITH_CROP else Presentation.LAYOUT_SCALE_TO_FIT
                val scale = c.optDouble("scale",1.0).toFloat()
                val fx = mutableListOf<Effect>(Presentation.createForWidthAndHeight(width,height,fit))
                val brightness = c.optDouble("brightness",0.0).toFloat()
                val contrast = c.optDouble("contrast",0.0).toFloat()
                val saturation = c.optDouble("saturation",0.0).toFloat()
                if(brightness!=0f) fx.add(Brightness((brightness/100).coerceIn(-1f,1f)))
                if(contrast!=0f) fx.add(Contrast((contrast/100).coerceIn(-1f,1f)))
                if(saturation!=0f) fx.add(HslAdjustment.Builder().adjustSaturation(saturation.coerceIn(-100f,100f)).build())
                if(scale!=1f) fx.add(ScaleAndRotateTransformation.Builder().setScale(scale,scale).build())
                item.setEffects(Effects(emptyList(),fx))
            } else {
                val gain = c.getDouble("volume").toFloat()
                if(gain!=1f){
                    val mix = ChannelMixingAudioProcessor()
                    for(ch in 1..8) {
                        val coefficients=FloatArray(ch*ch){ if(it%(ch+1)==0)gain else 0f }
                        mix.putChannelMixingMatrix(ChannelMixingMatrix(ch,ch,coefficients))
                    }
                    item.setEffects(Effects(listOf(mix),emptyList()))
                }
            }
            seq.addItem(item.build())
            cursor = c.us("end")
        }
        if(length>cursor+1000) seq.addGap(length-cursor)
        sequences.add(seq.build())
    }
    lane(videos,true)
    plan.list("audio").groupBy { it.getString("track") }.values.forEach { lane(it,false) }
    val effects = mutableListOf<Effect>(Presentation.createForWidthAndHeight(width,height,Presentation.LAYOUT_SCALE_TO_FIT))
    if(titles.isNotEmpty()){
        val overlays = titles.sortedBy { it.getInt("z") }.map { c ->
            val start = c.us("start")
            val end = c.us("end")
            val empty = SpannableString(" ")
            val line = SpannableString(c.getString("title"))
            line.setSpan(AbsoluteSizeSpan(c.getDouble("size").toInt()),0,line.length,0)
            line.setSpan(ForegroundColorSpan(Color.parseColor(c.getString("color"))),0,line.length,0)
            val scale = c.getDouble("scale").toFloat()
            val settings = StaticOverlaySettings.Builder().setScale(scale,scale)
                .setBackgroundFrameAnchor((2*c.getDouble("x")).toFloat().coerceIn(-1f,1f),
                    (-2*c.getDouble("y")).toFloat().coerceIn(-1f,1f)).build()
            object:TextOverlay(){
                override fun getOverlaySettings(presentationTimeUs:Long):OverlaySettings = settings
                override fun getText(presentationTimeUs:Long) = if(presentationTimeUs in start until end) line else empty
            }
        }
        effects.add(OverlayEffect(overlays))
    }
    return Composition.Builder(sequences).setEffects(Effects(emptyList(),effects)).build()
}

class MotionEngineModule:Module(){
    override fun definition() = ModuleDefinition {
        Name("MotionEngine")
        AsyncFunction("probe"){ uri:String ->
            val meta = MediaMetadataRetriever()
            try {
                meta.setDataSource(requireNotNull(Uri.parse(uri).path))
                fun number(k:Int)=meta.extractMetadata(k)?.toDoubleOrNull() ?: 0.0
                val rotated = number(MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION).toInt()%180!=0
                val duration = number(MediaMetadataRetriever.METADATA_KEY_DURATION)/1000
                val w=number(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH)
                val h=number(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT)
                val result = mutableMapOf<String,Any>("duration" to duration,
                    "hasAudio" to (meta.extractMetadata(MediaMetadataRetriever.METADATA_KEY_HAS_AUDIO)=="yes"),
                    "width" to if(rotated)h else w,"height" to if(rotated)w else h,
                    "fps" to if(duration>0) number(MediaMetadataRetriever.METADATA_KEY_VIDEO_FRAME_COUNT)/duration else 0.0)
                if(w>0 && android.os.Build.VERSION.SDK_INT>=27) runCatching {
                    meta.getScaledFrameAtTime(0L,MediaMetadataRetriever.OPTION_CLOSEST_SYNC,320,320)?.let { frame ->
                        val bytes=java.io.ByteArrayOutputStream()
                        frame.compress(android.graphics.Bitmap.CompressFormat.JPEG,72,bytes)
                        frame.recycle()
                        result["thumb"]="data:image/jpeg;base64,"+android.util.Base64.encodeToString(bytes.toByteArray(),android.util.Base64.NO_WRAP)
                    }
                }
                result
            }finally{meta.release()}
        }
        AsyncFunction("render"){ raw:String, promise:Promise ->
            val context = requireNotNull(appContext.reactContext)
            Handler(Looper.getMainLooper()).post {
                try{
                    val file = File(context.cacheDir,"movie-"+java.util.UUID.randomUUID()+".mp4")
                    val transformer = Transformer.Builder(context).setVideoMimeType(MimeTypes.VIDEO_H264)
                        .setAudioMimeType(MimeTypes.AUDIO_AAC).addListener(object:Transformer.Listener{
                            override fun onCompleted(composition:Composition,exportResult:ExportResult){
                                promise.resolve(Uri.fromFile(file).toString())
                            }
                            override fun onError(composition:Composition,exportResult:ExportResult,exportException:ExportException){
                                promise.reject("EXPORT",exportException.message,exportException)
                            }
                        }).build()
                    transformer.start(composition(raw),file.absolutePath)
                }catch(e:Exception){promise.reject("EXPORT",e.message,e)}
            }
            Unit
        }
        View(Monitor::class){
            Events("onTick","onFailure")
            Prop("plan"){view:Monitor,raw:String -> view.load(raw)}
            Prop("command"){view:Monitor,raw:String -> view.control(raw)}
            OnViewDestroys { view:Monitor -> view.close() }
        }
    }
}

class Monitor(context:Context,appContext:AppContext):ExpoView(context,appContext){
    override val shouldUseAndroidLayout = true
    private val surface = SurfaceView(context)
    private val onTick by EventDispatcher<Map<String,Any>>()
    private val onFailure by EventDispatcher<Map<String,Any>>()
    private var player:CompositionPlayer?=null
    private var position=0L
    private var playing=false
    init { addView(surface,LayoutParams(LayoutParams.MATCH_PARENT,LayoutParams.MATCH_PARENT)) }
    private val timer=object:Runnable{
        override fun run(){
            val p=player ?: return
            if(p.isPlaying) onTick(mapOf("time" to p.currentPosition/1000.0))
            if(playing)postDelayed(this,33)
        }
    }
    fun close(){
        removeCallbacks(timer)
        player?.release()
        player=null
    }
    fun load(raw:String){
        close()
        try{
            val p=CompositionPlayer.Builder(context).build()
            player=p
            p.addListener(object:Player.Listener{
                override fun onPlayerError(error:PlaybackException){onFailure(mapOf("message" to error.errorCodeName))}
                override fun onPlaybackStateChanged(state:Int){
                    if(state==Player.STATE_ENDED){
                        playing=false
                        onTick(mapOf("time" to p.currentPosition/1000.0,"ended" to true))
                    }
                }
            })
            p.setVideoSurfaceView(surface)
            p.setComposition(composition(raw),position)
            p.prepare()
            p.playWhenReady=playing
            if(playing)post(timer)
        }catch(e:Exception){ close();onFailure(mapOf("message" to (e.message ?: "Lecture impossible"))) }
    }
    fun control(raw:String){
        val cmd=JSONObject(raw)
        position=cmd.us("time")/1000
        playing=cmd.getBoolean("play")
        player?.seekTo(position)
        player?.playWhenReady=playing
        removeCallbacks(timer)
        if(playing)post(timer)
    }
}
