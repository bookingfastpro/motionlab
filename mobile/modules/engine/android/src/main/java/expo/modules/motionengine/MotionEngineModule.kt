package expo.modules.motionengine

import android.content.Context
import android.graphics.Color
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import androidx.media3.common.util.Size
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

private fun JSONObject.begin()=us("start")-(optDouble("overlap",0.0)*1e6).roundToLong()
private val hidden = StaticOverlaySettings.Builder().setAlphaScale(0f).build()

private fun pose(c:JSONObject,time:Long,w:Int,h:Int,fps:Int):OverlaySettings {
    val poses=c.getJSONArray("poses")
    val local=(time-c.us("start")).coerceAtLeast(0)
    val p=poses.getJSONArray((local*fps/1000000).toInt().coerceAtMost(poses.length()-1))
    val q=if(time>=c.us("start"))0.0 else (c.us("start")-time).toDouble()/(c.us("start")-c.begin()).coerceAtLeast(1L)
    val transition=c.optString("transition")
    val r=if(transition=="zoom")1-.38*q else 1.0
    var x=2*p.getDouble(1)/w-1
    var y=1-2*p.getDouble(2)/h
    when(transition){
        "slideLeft"->x+=q*2
        "slideRight"->x-=q*2
        "slideUp"->y-=q*2
        "slideDown"->y+=q*2
    }
    val sx=p.getDouble(4)*r
    val sy=p.getDouble(5)*r
    val bx=x.coerceIn(-1.0,1.0)
    val by=y.coerceIn(-1.0,1.0)
    if(sx<=.001||sy<=.001||kotlin.math.abs(bx-x)>sx||kotlin.math.abs(by-y)>sy)return hidden
    val alpha=p.getDouble(0)*(if(transition=="fade"||transition=="zoom")1-q else 1.0)
    return StaticOverlaySettings.Builder().setAlphaScale(alpha.toFloat().coerceIn(0f,1f))
        .setBackgroundFrameAnchor(bx.toFloat(),by.toFloat())
        .setOverlayFrameAnchor(((bx-x)/sx).toFloat(),((by-y)/sy).toFloat())
        .setRotationDegrees(-Math.toDegrees(p.getDouble(3)).toFloat())
        .setScale(sx.toFloat(),sy.toFloat()).build()
}

private fun lut(file:File):SingleColorLut {
    val values=java.nio.ByteBuffer.wrap(file.readBytes()).order(java.nio.ByteOrder.LITTLE_ENDIAN).asFloatBuffer()
    return SingleColorLut.createFromCube(Array(32){r->Array(32){g->IntArray(32){b->
        val i=(r+g*32+b*1024)*4
        Color.rgb((values[i]*255).toInt(),(values[i+1]*255).toInt(),(values[i+2]*255).toInt())
    }}})
}

private fun composition(raw:String): Composition {
    val plan = JSONObject(raw)
    val root = File(requireNotNull(Uri.parse(plan.getString("root")).path))
    val width = plan.getInt("width")
    val height = plan.getInt("height")
    val length = plan.us("length")
    val cache=File(requireNotNull(Uri.parse(plan.getString("workspace")).path))
    val fps=plan.getInt("fps")
    val sequences = mutableListOf<EditedMediaItemSequence>()
    val visual = plan.list("visual")
    val titles = visual.filter { it.has("title") }
    val videos = visual.filterNot { it.has("title") }
    fun lane(clips:List<JSONObject>, video:Boolean) {
        val track = if(video) C.TRACK_TYPE_VIDEO else C.TRACK_TYPE_AUDIO
        val seq = EditedMediaItemSequence.Builder(setOf(track))
        var cursor = 0L
        for(c in clips){
            val start = c.begin()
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
            val speed = (c.getDouble("speed")*(c.us("end")-c.us("start"))/(c.us("end")-start)).toFloat()
            if(!image && speed!=1f) item.setSpeed(object:SpeedProvider {
                override fun getSpeed(timeUs:Long)=speed
                override fun getNextSpeedChangeTimeUs(timeUs:Long)=C.TIME_UNSET
            })
            if(video){
                if(image) item.setFrameRate(plan.getInt("fps"))
                val fit = if(c.optBoolean("cover")) Presentation.LAYOUT_SCALE_TO_FIT_WITH_CROP else Presentation.LAYOUT_SCALE_TO_FIT
                val first=c.getJSONArray("poses").getJSONArray(0)
                val frameWidth=first.getDouble(8).toInt().coerceIn(2,width*2)
                val frameHeight=first.getDouble(9).toInt().coerceIn(2,height*2)
                val fx = mutableListOf<Effect>(Presentation.createForWidthAndHeight(frameWidth,frameHeight,if(c.optBoolean("frame"))Presentation.LAYOUT_SCALE_TO_FIT_WITH_CROP else fit))
                val brightness = c.optDouble("brightness",0.0).toFloat()
                val contrast = c.optDouble("contrast",0.0).toFloat()
                val saturation = c.optDouble("saturation",0.0).toFloat()
                if(brightness!=0f) fx.add(Brightness((brightness/100).coerceIn(-1f,1f)))
                if(contrast!=0f) fx.add(Contrast((contrast/100).coerceIn(-1f,1f)))
                if(saturation!=0f) fx.add(HslAdjustment.Builder().adjustSaturation(saturation.coerceIn(-100f,100f)).build())
                if(c.has("cube"))fx.add(lut(File(cache,c.getString("cube"))))
                if(c.optDouble("blur",0.0)>0)fx.add(GaussianBlur(c.getDouble("blur").toFloat()))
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
    // La première séquence de Media3 est au premier plan. Les intervalles
    // disjoints partagent un décodeur, les raccords passent sur un autre.
    val lanes=mutableListOf<MutableList<JSONObject>>()
    for(c in videos.sortedWith(compareByDescending<JSONObject>{it.getInt("z")}.thenByDescending{it.us("start")})){
        var min=0
        for((i,items) in lanes.withIndex())if(items.any{it.begin()<c.us("end") && it.us("end")>c.begin()})min=i+1
        if(min==lanes.size)lanes.add(mutableListOf())
        lanes[min].add(c)
    }
    if(lanes.isEmpty()) lanes.add(mutableListOf())
    lanes.forEach{it.sortBy{c->c.begin()};lane(it,true)}
    val compositor=object:VideoCompositorSettings{
        override fun getOutputSize(inputSizes:List<Size>)=Size(width,height)
        override fun getOverlaySettings(inputId:Int,presentationTimeUs:Long):OverlaySettings{
            val c=lanes.getOrNull(inputId)?.firstOrNull{ presentationTimeUs in it.begin() until it.us("end") } ?: return hidden
            return pose(c,presentationTimeUs,width,height,fps)
        }
    }
    plan.list("audio").groupBy { it.getString("track") }.values.forEach { lane(it,false) }
    val effects = mutableListOf<Effect>(Presentation.createForWidthAndHeight(width,height,Presentation.LAYOUT_SCALE_TO_FIT))
    for(group in titles.groupBy{it.getInt("z")}.toSortedMap().values){
        val overlay=object:BitmapOverlay(){
            private val empty=Bitmap.createBitmap(1,1,Bitmap.Config.ARGB_8888)
            private var last=""
            private var bitmap=empty
            fun active(t:Long)=group.firstOrNull{t in it.us("start") until it.us("end")}
            override fun getOverlaySettings(presentationTimeUs:Long):OverlaySettings =
                active(presentationTimeUs)?.let{pose(it,presentationTimeUs,width,height,fps)} ?: hidden
            override fun getBitmap(presentationTimeUs:Long):Bitmap{
                val c=active(presentationTimeUs) ?: return empty
                val i=((presentationTimeUs-c.us("start"))*c.getInt("textureRate")/1000000).toInt().coerceAtMost(c.getInt("textureCount")-1)
                val name=c.getString("texture").removeSuffix(".png")+(if(i>0)".$i" else "")+".png"
                if(name!=last){
                    bitmap=requireNotNull(BitmapFactory.decodeFile(File(cache,name).path))
                    last=name
                }
                return bitmap
            }
        }
        effects.add(OverlayEffect(listOf(overlay)))
    }
    return Composition.Builder(sequences).setVideoCompositorSettings(compositor).setEffects(Effects(emptyList(),effects)).build()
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
            val p=CompositionPlayer.Builder(context).setVideoGraphFactory(MultipleInputVideoGraph.Factory()).build()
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
